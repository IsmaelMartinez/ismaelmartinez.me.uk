"""What every Critter Rescue render shares: meshes from arrays, materials, fur, light and camera.

One Blender unit is one level unit (a terrain cell). x runs right, z up, and the
camera looks along +y, so a sprite's pixels are level units times its scale.
"""
import math
import bpy
import numpy as np
from mathutils import Vector


def srgb(h):
    """A '#rrggbb' as the linear colour Blender wants."""
    c = np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255
    return tuple(np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4))


def reset(samples=48, denoise=False):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    s.cycles.samples = samples
    s.cycles.use_denoising = denoise
    s.cycles.use_adaptive_sampling = True
    s.cycles.adaptive_threshold = 0.02
    s.cycles.max_bounces = 6
    s.cycles.transparent_max_bounces = 16
    s.render.film_transparent = True
    s.render.use_persistent_data = True
    s.render.image_settings.file_format = 'PNG'
    s.render.image_settings.color_mode = 'RGBA'
    s.view_settings.view_transform = 'Standard'
    return s


def material(name, col, rough=0.6, metal=0.0, through=0.0, glow=0.0, coat=0.0, vertex=None, sheen=0.0):
    """A principled material; `vertex` names a colour attribute that multiplies nothing and replaces `col`."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    b = t.nodes['Principled BSDF']
    col = srgb(col) if isinstance(col, str) else col
    b.inputs['Base Color'].default_value = (*col, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Sheen Weight'].default_value = sheen
    if glow:
        b.inputs['Emission Color'].default_value = (*col, 1)
        b.inputs['Emission Strength'].default_value = glow
    src = None
    if vertex:
        a = t.nodes.new('ShaderNodeVertexColor')
        a.layer_name = vertex
        src = a.outputs[0]
        t.links.new(src, b.inputs['Base Color'])
    if through:
        g = t.nodes.new('ShaderNodeBsdfTranslucent')
        g.inputs[0].default_value = (*col, 1)
        if src:
            t.links.new(src, g.inputs[0])
        x = t.nodes.new('ShaderNodeMixShader')
        x.inputs[0].default_value = through
        t.links.new(b.outputs[0], x.inputs[1])
        t.links.new(g.outputs[0], x.inputs[2])
        t.links.new(x.outputs[0], t.nodes['Material Output'].inputs[0])
    return m


def mesh(name, verts, faces, mats=(), colour=None, which=None, smooth=False, parent=None):
    """An object from numpy vertices and same-length faces, with a colour for each vertex if given."""
    verts, faces = np.asarray(verts, 'f4'), np.asarray(faces, 'i4')
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(verts))
    me.vertices.foreach_set('co', verts.ravel())
    me.loops.add(faces.size)
    me.loops.foreach_set('vertex_index', faces.ravel())
    me.polygons.add(len(faces))
    me.polygons.foreach_set('loop_start', np.arange(0, faces.size, faces.shape[1], dtype='i4'))
    if which is not None:
        me.polygons.foreach_set('material_index', np.asarray(which, 'i4'))
    if smooth:
        me.polygons.foreach_set('use_smooth', np.ones(len(faces), bool))
    me.update(calc_edges=True)
    if colour is not None:
        a = me.color_attributes.new('col', 'FLOAT_COLOR', 'POINT')
        a.data.foreach_set('color', np.hstack([np.asarray(colour, 'f4'), np.ones((len(verts), 1), 'f4')]).ravel())
    for m in mats:
        me.materials.append(m)
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    o.parent = parent
    return o


def ball(name, r, at=(0, 0, 0), mat=None, parent=None, shape=None, seg=40):
    """An ellipsoid of radii `r`; `shape` may push its unit vertices about first."""
    u = np.linspace(0, 2 * math.pi, seg, endpoint=False)
    v = np.linspace(0, math.pi, seg // 2 + 1)
    U, Vv = np.meshgrid(u, v)
    P = np.stack([np.cos(U) * np.sin(Vv), np.sin(U) * np.sin(Vv), np.cos(Vv)], -1).reshape(-1, 3)
    if shape:
        P = shape(P)
    P = P * np.array(r if hasattr(r, '__len__') else (r, r, r))
    i = np.arange((seg // 2) * seg)
    j = (i // seg) * seg + (i + 1) % seg
    F = np.stack([i, i + seg, j + seg, j], 1)
    o = mesh(name, P, F, [mat] if mat else [], smooth=True, parent=parent)
    o.location = at
    return o


def box(name, size, at=(0, 0, 0), mat=None, parent=None, bevel=0.0, rot=(0, 0, 0)):
    x, y, z = (s / 2 for s in size)
    V = [(a * x, b * y, c * z) for a in (-1, 1) for b in (-1, 1) for c in (-1, 1)]
    F = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    o = mesh(name, V, F, [mat] if mat else [], parent=parent)
    o.location, o.rotation_euler = at, rot
    if bevel:
        m = o.modifiers.new('b', 'BEVEL')
        m.width, m.segments = bevel, 3
        for p in o.data.polygons:
            p.use_smooth = True
    return o


def lathe(name, profile, mat=None, parent=None, at=(0, 0, 0), seg=40, rot=(0, 0, 0)):
    """A turned solid from (radius, height) pairs."""
    pr = np.array(profile, float)
    a = np.linspace(0, 2 * math.pi, seg, endpoint=False)
    V = np.stack([pr[:, None, 0] * np.cos(a), pr[:, None, 0] * np.sin(a), np.repeat(pr[:, 1:2], seg, 1)], -1).reshape(-1, 3)
    i = np.arange((len(pr) - 1) * seg)
    j = (i // seg) * seg + (i + 1) % seg
    o = mesh(name, V, np.stack([i, j, j + seg, i + seg], 1), [mat] if mat else [], smooth=True, parent=parent)
    o.location, o.rotation_euler = at, rot
    return o


def tube(name, pts, r, mat=None, parent=None, taper=None):
    """A round bezier through `pts`. Keep the object and call `bend` to move it."""
    c = bpy.data.curves.new(name, 'CURVE')
    c.dimensions, c.bevel_depth, c.bevel_resolution, c.use_fill_caps = '3D', r, 5, True
    s = c.splines.new('BEZIER')
    s.bezier_points.add(len(pts) - 1)
    if mat:
        c.materials.append(mat)
    o = bpy.data.objects.new(name, c)
    bpy.context.scene.collection.objects.link(o)
    o.parent = parent
    bend(o, pts, taper)
    return o


def bend(o, pts, taper=None):
    s = o.data.splines[0]
    for i, (b, p) in enumerate(zip(s.bezier_points, pts)):
        b.co = p
        b.handle_left_type = b.handle_right_type = 'AUTO'
        b.radius = taper[i] if taper else 1


def fur(name, seats, normals, length, width, colour, mat, parent=None, comb=(0, 0, -0.35), seed=1, curl=0.25, bits=3):
    """Thousands of tapering strands as ribbons, combed by `comb` and coloured root to tip."""
    g = np.random.default_rng(seed)
    n = len(seats)
    length = np.broadcast_to(length, n)[:, None] * g.uniform(0.65, 1.25, (n, 1))
    d = normals + g.normal(0, curl, (n, 3)) + np.asarray(comb)
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    side = np.cross(d, g.normal(0, 1, (n, 3)))
    side /= np.linalg.norm(side, axis=1, keepdims=True)
    rows = []
    droop = np.asarray(comb) * 0.6
    for k in range(bits + 1):
        t = k / bits
        p = seats + d * length * t + droop * length * t * t
        w = width * (1 - t) ** 0.8 + 0.004
        rows += [p - side * w, p + side * w]
    V = np.stack(rows, 1).reshape(-1, 3)
    m = 2 * (bits + 1)
    base = np.arange(n)[:, None] * m
    F = np.concatenate([base + np.array([[2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2]]) for k in range(bits)], 0)
    tone = np.concatenate([np.repeat((0.62 + 0.55 * k / bits), 2) for k in range(bits + 1)])
    C = (np.asarray(colour)[:, None, :] * g.uniform(0.82, 1.18, (n, 1, 1)) * tone[None, :, None]).reshape(-1, 3)
    return mesh(name, V, F, [mat], colour=C.clip(0, 1), parent=parent)


def scatter_ball(n, r, seed=1, shape=None):
    """Even points on an ellipsoid with their normals."""
    i = np.arange(n) + 0.5
    ph = np.arccos(1 - 2 * i / n)
    th = math.pi * (1 + 5 ** 0.5) * i
    P = np.stack([np.cos(th) * np.sin(ph), np.sin(th) * np.sin(ph), np.cos(ph)], 1)
    r = np.array(r)
    N = P / r
    N /= np.linalg.norm(N, axis=1, keepdims=True)
    return (shape(P) if shape else P) * r, N


def sun(name, toward, power, angle=0.1, col=(1, 1, 1)):
    """A sun shining along `toward`."""
    l = bpy.data.lights.new(name, 'SUN')
    l.energy, l.angle, l.color = power, angle, col
    o = bpy.data.objects.new(name, l)
    o.rotation_euler = Vector(toward).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.collection.objects.link(o)
    return o


def world(top, bottom, power=1.0):
    """A plain sky dome that fades from `bottom` at the ground to `top` overhead."""
    w = bpy.data.worlds.new('w')
    bpy.context.scene.world = w
    w.use_nodes = True
    t = w.node_tree
    co = t.nodes.new('ShaderNodeTexCoord')
    sp = t.nodes.new('ShaderNodeSeparateXYZ')
    mr = t.nodes.new('ShaderNodeMapRange')
    mr.inputs[1].default_value, mr.inputs[2].default_value = -0.2, 0.9
    mx = t.nodes.new('ShaderNodeMix')
    mx.data_type = 'RGBA'
    mx.inputs[6].default_value, mx.inputs[7].default_value = (*bottom, 1), (*top, 1)
    t.links.new(co.outputs['Generated'], sp.inputs[0])
    t.links.new(sp.outputs[2], mr.inputs[0])
    t.links.new(mr.outputs[0], mx.inputs[0])
    t.links.new(mx.outputs[2], t.nodes['Background'].inputs[0])
    t.nodes['Background'].inputs[1].default_value = power
    return w


def camera(width, px, height_px, mid_x=0.0, foot=0.0, tilt=0.0, away=200):
    """An orthographic camera `width` units across, whose lowest row shows height `foot` at y = 0."""
    s = bpy.context.scene
    c = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    s.collection.objects.link(c)
    s.camera = c
    c.data.type = 'ORTHO'
    c.data.sensor_fit = 'HORIZONTAL'
    c.data.ortho_scale = width
    c.data.clip_end = away * 4
    s.render.resolution_x, s.render.resolution_y = px, height_px
    tall = width * height_px / px
    look = Vector((0, math.cos(tilt), -math.sin(tilt)))
    up = Vector((0, math.sin(tilt), math.cos(tilt)))
    c.location = Vector((mid_x, 0, foot)) + up * (tall / 2) - look * away
    c.rotation_euler = (math.pi / 2 - tilt, 0, 0)
    return c


def shoot(path):
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
