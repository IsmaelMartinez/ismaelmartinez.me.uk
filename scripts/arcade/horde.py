"""Renders Line Hold's horde: a goblin raider, a hellhound, a horned ogre and the warlord, each walking.

Not in CI. Needs `pip install bpy numpy pillow`:

    python3 scripts/arcade/horde.py <out dir> [name ...]     then `pack` for the sheet

One unit is one of the game's, and a tile of road is 28.3 of them long. The camera stands where the field's does,
thirty degrees up; `down` is a marcher coming towards us to the right and `up` one going away, and the game turns
the pictures over for the other two ways. Bodies are bones fattened into muscle and fused into one skin, so a limb
grows out of a body instead of being stuck to it. A foot on the ground stays where it is: `STRIDE` is how far a
marcher travels in one turn of its loop, and the game picks the frame by the ground it has covered.
"""
import math
import os
import sys
import numpy as np
import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, '..', 'critters')]
from stage import *
from body import *
from sheet import pack

OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)
SCALE = float(os.environ.get('SCALE', 5))
SAMPLES = int(os.environ.get('SAMPLES', 24))
FRAMES = 12
STRIDE = dict(scout=17, sprinter=38, brute=21, warlord=25)
SIZE = dict(scout=(40, 40, 9), sprinter=(52, 40, 12), brute=(52, 50, 11), warlord=(76, 72, 15))


def scene(kind):
    reset(samples=SAMPLES, denoise=True)
    world(srgb('#a9b8ff'), srgb('#5a4a6a'), 0.75)
    sun('key', (0.25, 0.75, -1.0), 4.8, 0.15, (1.0, 0.93, 0.82))
    sun('moon', (-0.7, -0.9, -0.5), 4.2, 0.15, (0.62, 0.78, 1.0))
    sun('moon2', (0.9, -0.7, -0.35), 2.6, 0.15, (0.75, 0.7, 1.0))
    w, h, foot = SIZE[kind]
    c = camera(w, int(w * SCALE), int(h * SCALE), tilt=math.radians(30), foot=0)
    # Put the marcher's own spot `foot` units above the bottom row.
    c.location -= Vector((0, math.sin(math.radians(30)), math.cos(math.radians(30)))) * foot


def ink():
    return dict(
        eye=material('eye', '#ffd21f', 0.4, glow=6.0), fire=material('fire', '#ff7a18', 0.5, glow=5.0), bone=material('bone', '#f1e4c4', 0.45, coat=0.3),
        dark=material('dark', '#1c1620', 0.7), mouth=material('mouth', '#3a0d18', 0.7),
        leather=material('leather', '#6f4526', 0.7), belt=material('belt', '#3b2416', 0.7), wood=material('wood', '#8a5a30', 0.75),
        steel=material('steel', '#c3ccdb', 0.28, metal=0.7), iron=material('iron', '#4b4f63', 0.36, metal=0.6), gold=material('gold', '#f2b53a', 0.3, metal=0.6))


def eyes(at, r, gap, M, tilt=0.35):
    """Two burning slits under a brow."""
    for s in (-1, 1):
        o = ball('eye', (r * 0.6, r * 1.15, r * 0.62), (at[0], at[1] + s * gap, at[2]), M['eye'], root(), seg=16)
        o.rotation_euler = (-s * tilt, 0, 0)


# ---------------------------------------------------------------- the goblin raider

def scout(p, M):
    skin = M['skin']
    bob = -0.35 * math.cos(p * 2 * math.tau)
    hip = V(-0.6, 0, 6.0 + bob)
    chest = rx(hip + V(0, 0, 4.4), hip, 42)
    head = chest + V(2.7, 0, 1.9)
    parts = [bone(hip, chest, 1.45, 1.75), egg(chest, (1.75, 2.35, 1.6)), bone(chest, head, 0.9, 0.9)]
    for s, ph in ((-1, 0), (1, 0.5)):
        f, up = leg_at(p + ph)
        h = hip + V(0, s * 1.15, -0.2); foot = V(f * STRIDE['scout'] / 4 - 0.2, s * 1.5, 0.55 + up * 2.2)
        k = knee(h, foot, 3.4, 3.3)
        parts += [bone(h, k, 1.05, 0.72), bone(k, foot, 0.72, 0.5)]
        flesh('foot', [bone(foot, foot + V(2.0, s * 0.3, -0.12 - up * 0.5), 0.62, 0.42)], M['belt'], 0.25, 3)
    # The far hand trails; the near one carries the spear low, ready to thrust.
    a = 26 * math.sin(p * math.tau)
    sh = chest + V(0.2, 2.1, 0.5); el = sh + swing(-25 - a, 0.55) * 2.9; ha = el + swing(38 - a, 0.1) * 2.9
    parts += [bone(sh, el, 0.8, 0.55), bone(el, ha, 0.55, 0.45), egg(ha, (0.72, 0.6, 0.72))]
    sh = chest + V(0.2, -2.1, 0.5); el = sh + swing(-38 + a * 0.3, -0.5) * 2.9; hb = el + swing(66 + a * 0.3, -0.05) * 2.9
    parts += [bone(sh, el, 0.8, 0.55), bone(el, hb, 0.55, 0.45), egg(hb, (0.75, 0.65, 0.75))]
    # A wedge of a head: heavy brow, long nose, longer ears.
    parts += [egg(head, (2.15, 2.0, 1.75)), bone(head + V(0.6, 0, -0.7), head + V(2.0, 0, -1.2), 1.35, 0.75), bone(head + V(1.5, 0, 0.25), head + V(3.6, 0, -0.75), 0.55, 0.3), bone(head + V(1.35, -1.1, 0.75), head + V(1.35, 1.1, 0.75), 0.55, 0.55)]
    flesh('body', parts, skin, 0.24, 4)
    for s in (-1, 1):
        flap = 0.5 * math.sin(p * 2 * math.tau + 1)
        horn([head + V(-0.1, s * 1.6, 0.3), head + V(-1.3, s * 3.8, 1.2 + flap * 0.5), head + V(-2.9, s * 5.8, 1.5 + flap)], [1.0, 0.72, 0.06], skin)
        horn([head + V(2.0, s * 0.55, -1.5), head + V(2.35, s * 0.6, -0.55)], [0.26, 0.03], M['bone'], 8)
    eyes(head + V(1.95, 0, 0.12), 0.62, 0.82, M)
    # Ragged jerkin, belt, a strap with a knife, and a tuft of hair.
    flesh('jerkin', [bone(hip + V(0, 0, 0.2), chest + V(-0.25, 0, -0.1), 1.72, 1.95), egg(chest + V(-0.2, 0, 0.1), (1.85, 2.45, 1.55))], M['leather'], 0.24, 3)
    flesh('belt', [egg(hip + V(0, 0, 0.35), (1.95, 1.95, 0.42))], M['belt'], 0.2, 1)
    for k in range(9):
        a0 = k * math.tau / 9; d = V(math.cos(a0), math.sin(a0), 0)
        blade([(0, -0.75), (0, 0.75), (2.0 + 0.7 * (k % 2), 0.1)], 0.12, M['leather'], hip + d * 1.55 + V(0, 0, 0.3), V(d[0] * 0.35, d[1] * 0.35, -1), V(-d[1], d[0], 0))
    for k in range(4):
        horn([head + V(-0.4 - k * 0.45, 0, 1.55 - k * 0.2), head + V(-1.2 - k * 0.55, 0, 3.6 - k * 0.55)], [0.42, 0.04], M['dark'], 8)
    d = V(0.93, 0.12, 0.34); d /= np.linalg.norm(d)
    horn([hb - d * 5.5, hb + d * 7.0], [0.3, 0.3], M['wood'], 8)
    blade([(0, -0.35), (0.7, -1.15), (4.0, 0), (0.7, 1.15), (0, 0.35)], 0.35, M['steel'], hb + d * 6.8, d, V(0.0, 1, 0.5))
    ball('knot', 0.55, hb + d * 6.8, M['red'], root(), seg=12)


# ---------------------------------------------------------------- the hellhound

def sprinter(p, M):
    skin = M['skin']
    # A gallop: the back coils and throws, hind legs then fore.
    c = math.sin(p * math.tau)
    lift = 0.9 + 0.9 * math.sin(p * math.tau + 0.9)
    hips = V(-5.2, 0, 7.0 + lift - c * 0.7); chest = V(3.4 + c * 0.7, 0, 7.4 + lift + c * 0.6); mid = (hips + chest) / 2 + V(0, 0, 0.6 - c * 1.1)
    neck = chest + V(2.5, 0, 2.2); head = chest + V(4.6, 0, 3.0 - c * 0.5)
    parts = [egg(chest, (2.9, 2.0, 2.7)), bone(chest, mid, 2.2, 1.45), bone(mid, hips, 1.45, 1.65), egg(hips, (2.0, 1.75, 1.9)), bone(chest + V(0.6, 0, 0.7), neck, 1.75, 1.3), bone(neck, head, 1.35, 1.25)]
    parts += [egg(head, (1.7, 1.45, 1.35)), bone(head + V(0.8, 0, -0.15), head + V(3.5, 0, -0.55), 0.95, 0.62), bone(head + V(0.5, 0, -1.0), head + V(2.9, 0, -2.0), 0.6, 0.38)]
    reach = STRIDE['sprinter'] / 7.2
    for s in (-1, 1):
        # Fore pair and hind pair, each a little out of step.
        f, up = leg_at(p + 0.08 * s, 0.32)
        sh = chest + V(0.2, s * 1.5, -0.8); foot = V(sh[0] + 0.6 + f * reach, s * 1.6, 0.5 + up * 3.4)
        k = knee(sh, foot, 4.3, 4.5, -1)
        parts += [bone(sh, k, 1.3, 0.75), bone(k, foot, 0.72, 0.5), bone(foot, foot + V(1.0, 0, -0.1), 0.62, 0.48)]
        f, up = leg_at(p + 0.45 + 0.08 * s, 0.32)
        hp = hips + V(-0.1, s * 1.35, -0.3); foot = V(hp[0] + 0.4 + f * reach, s * 1.55, 0.5 + up * 3.0)
        hock = foot + V(-1.6, 0, 2.7 - up * 0.4); k = knee(hp, hock, 3.6, 3.7, 1)
        parts += [bone(hp, k, 1.55, 0.9), bone(k, hock, 0.85, 0.5), bone(hock, foot, 0.5, 0.45), bone(foot, foot + V(1.0, 0, -0.1), 0.62, 0.48)]
    flesh('body', parts, skin, 0.27, 4)
    horn([head + V(0.8, 0, -0.75), head + V(2.9, 0, -1.35)], [0.75, 0.4], M['mouth'], 10)
    for s in (-1, 1):
        horn([head + V(-0.5, s * 0.8, 0.9), head + V(-1.9, s * 1.3, 2.2), head + V(-3.4, s * 1.5, 2.6)], [0.62, 0.42, 0.04], skin, 10)
        for k in range(3): horn([head + V(3.5 - k * 0.75, s * 0.5, -0.8), head + V(3.45 - k * 0.75, s * 0.5, -1.65 + 0.15 * k)], [0.2, 0.02], M['bone'], 6)
    eyes(head + V(1.35, 0, 0.62), 0.52, 0.72, M, 0.5)
    # A burning mane down the spine, and a whip of a tail.
    spine = [head + V(-0.8, 0, 1.2), neck + V(-0.6, 0, 1.4), chest + V(-0.4, 0, 2.5), (chest + mid) / 2 + V(0, 0, 1.9), mid + V(0, 0, 1.3), (mid + hips) / 2 + V(0, 0, 1.5)]
    for k, q in enumerate(spine):
        wave = 0.5 * math.sin(p * 2 * math.tau + k)
        size = [2.6, 3.4, 3.4, 2.8, 2.2, 1.6][k]
        for s in (-0.35, 0.35): horn([q + V(0.6, s, -0.5), q + V(-1.0, s * 1.6, size * 0.6), q + V(-2.6, s * 2 + wave * 0.4, size + wave * 0.3)], [0.75, 0.5, 0.04], M['fire'] if s > 0 else M['mane'], 8)
    horn([hips + V(-1.2, 0, 0.8), hips + V(-4.0, 0.4 * c, 1.8 + c), hips + V(-7.2, 1.0 * c, 1.2 + c * 1.6)], [0.75, 0.45, 0.1], skin)
    horn([hips + V(-6.4, 0.9 * c, 1.3 + c * 1.5), hips + V(-9.2, 1.2 * c, 2.2 + c * 1.6)], [0.85, 0.05], M['fire'], 8)


# ---------------------------------------------------------------- the ogre

def brute(p, M):
    skin = M['skin']
    bob = -0.45 * math.cos(p * 2 * math.tau); roll = math.sin(p * math.tau) * 0.5
    hip = V(-0.4, 0, 8.2 + bob)
    chest = rx(hip + V(0, roll * 0.3, 6.6), hip, 24)
    head = chest + V(2.7, 0, 1.5)
    parts = [bone(hip, hip + (chest - hip) * 0.5, 2.3, 2.5), egg(chest, (2.9, 4.1, 2.9)), egg(chest + V(1.4, -1.6, -0.5), (1.7, 1.9, 1.5)), egg(chest + V(1.4, 1.6, -0.5), (1.7, 1.9, 1.5)), bone(chest + V(0, 0, 1.2), head, 1.9, 1.5)]
    boots = []
    for s, ph in ((-1, 0), (1, 0.5)):
        f, up = leg_at(p + ph, 0.56)
        h = hip + V(0, s * 1.7, -0.4); foot = V(f * STRIDE['brute'] / 4 - 0.3, s * 2.3, 0.95 + up * 2.0)
        k = knee(h, foot, 4.3, 4.0)
        parts += [bone(h, k, 1.9, 1.3), bone(k, foot, 1.35, 1.0), bone(foot, foot + V(2.0, s * 0.3, -0.25), 1.05, 0.85)]
        for t in (-0.55, 0.1, 0.75): horn([foot + V(2.4, s * 0.3 + t, -0.2), foot + V(3.5, s * 0.3 + t * 1.2, -0.6)], [0.34, 0.04], M['bone'], 7)
        boots.append(k)
    a = 16 * math.sin(p * math.tau)
    # Great arms: a fist by the knee, and the club carried low on our side.
    sh = chest + V(0, 4.0, 0.8); el = sh + swing(-8 - a, 0.42) * 4.9; ha = el + swing(26 - a, 0.05) * 4.6
    parts += [egg(sh, (1.9, 1.8, 1.9)), bone(sh, el, 1.65, 1.3), bone(el, ha, 1.45, 1.05), egg(ha, (1.35, 1.25, 1.35))]
    sh2 = chest + V(0, -4.0, 0.8); el = sh2 + swing(-26 + a, -0.42) * 4.9; hb = el + swing(48 + a, -0.05) * 4.6
    parts += [egg(sh2, (1.9, 1.8, 1.9)), bone(sh2, el, 1.65, 1.3), bone(el, hb, 1.45, 1.05), egg(hb, (1.4, 1.3, 1.4))]
    parts += [egg(head, (1.85, 1.75, 1.8)), bone(head + V(0.7, -0.9, -1.0), head + V(0.7, 0.9, -1.0), 1.15, 1.15), bone(head + V(1.3, -1.0, 0.55), head + V(1.3, 1.0, 0.55), 0.6, 0.6), egg(head + V(1.75, 0, -0.25), (0.6, 0.6, 0.5))]
    flesh('body', parts, skin, 0.32, 5)
    for s in (-1, 1):
        horn([head + V(0.1, s * 1.3, 0.9), head + V(0.1, s * 3.3, 1.7), head + V(1.2, s * 3.9, 4.2)], [0.85, 0.68, 0.05], M['bone'])
        horn([head + V(1.5, s * 0.95, -1.35), head + V(2.35, s * 1.15, -0.95), head + V(2.35, s * 1.2, 0.35)], [0.42, 0.36, 0.03], M['bone'], 8)
    eyes(head + V(1.72, 0, 0.18), 0.5, 0.85, M)
    # One iron shoulder, its straps, a hide kilt with a skull on the belt.
    o = lathe('pauldron', [(0, 2.35), (1.1, 2.2), (2.1, 1.4), (2.65, 0.1), (2.8, -0.9), (2.5, -0.9), (2.3, 0.1)], M['iron'], root(), sh, 24, (math.radians(-26), 0, 0))
    for a0, t in ((0, 0), (0.9, 1), (-0.9, 1), (2.4, 1), (-2.4, 1)):
        d = V(math.cos(a0) * 0.6 * t, 0.6 + math.sin(a0) * 0.36 * t, 1); d /= np.linalg.norm(d)
        horn([sh + d * 2.1, sh + d * 4.3], [0.52, 0.03], M['bone'] if t else M['steel'], 8)
    pts = [chest + V(2.3, 2.6, 2.0), chest + V(3.35, 0.3, 0.4), chest + V(2.4, -2.4, -1.9), hip + V(0.5, -2.5, 2.4)]
    horn(pts, [0.42] * 4, M['belt'], 8)
    flesh('belt', [egg(hip + V(0, 0, 0.7), (2.65, 2.75, 0.75))], M['belt'], 0.25, 2)
    for k in range(11):
        a0 = k * math.tau / 11; d = V(math.cos(a0), math.sin(a0), 0); L = 3.6 + 0.9 * ((k * 7) % 3 - 1)
        blade([(0, -1.0), (0, 1.0), (L * 0.7, 0.7), (L, -0.1), (L * 0.75, -0.7)], 0.2, M['leather'] if k % 2 else M['belt'], hip + d * 2.35 + V(0, 0, 0.6), V(d[0] * 0.3, d[1] * 0.3, -1), V(-d[1], d[0], 0))
    flesh('skull', [egg(hip + V(2.75, 0, 0.8), (0.6, 0.85, 0.85)), egg(hip + V(2.85, 0, 0.0), (0.45, 0.5, 0.5))], M['bone'], 0.16, 1)
    for s in (-1, 1): ball('pit', 0.26, hip + V(3.3, s * 0.34, 0.85), M['dark'], root(), seg=10)
    # The club, a tree root with iron through it.
    d = V(0.2, -0.5, 0.86); d /= np.linalg.norm(d)
    horn([hb - d * 1.8, hb + d * 2.5, hb + d * 7.0, hb + d * 9.6], [0.6, 0.7, 1.6, 1.35], M['wood'], 14)
    x, y, _ = basis(d)
    for r in (5.2, 8.1): lathe('hoop', [(1.2, -0.35), (1.72, -0.35), (1.72, 0.35), (1.2, 0.35)], M['iron'], root(), hb + d * r, 20, Vector(d).to_track_quat('Z', 'Y').to_euler())
    for k in range(10):
        a0 = k * 2.4; e = x * math.cos(a0) + y * math.sin(a0); q = hb + d * (5.6 + k * 0.42)
        horn([q + e * 1.2, q + e * 2.9], [0.4, 0.03], M['steel'], 7)


# ---------------------------------------------------------------- the warlord

def warlord(p, M):
    skin, iron, gold = M['skin'], M['plate'], M['gold']
    bob = -0.45 * math.cos(p * 2 * math.tau)
    hip = V(-0.3, 0, 13.0 + bob)
    chest = rx(hip + V(0, 0, 8.6), hip, 9)
    head = chest + V(1.5, 0, 5.0)
    flesh('core', [bone(hip, chest, 2.3, 2.8), egg(chest, (2.6, 4.0, 2.8)), bone(chest, head, 1.5, 1.4)], M['dark'], 0.36, 3)
    # Plate over it: a breastplate cut to a waist, with fire behind the ribs.
    flesh('breast', [egg(chest + V(0.35, 0, 0.3), (3.0, 4.3, 3.0)), bone(chest + V(0.2, 0, -1.5), hip + V(0.4, 0, 2.6), 2.9, 2.3)], iron, 0.3, 3)
    for k in range(2):
        for s in (-1, 1): horn([chest + V(3.25 - k * 0.2, s * 0.35, -0.3 - k * 1.25), chest + V(2.75 - k * 0.2, s * 2.3, 0.5 - k * 1.2)], [0.3, 0.12], M['fire'], 7)
    horn([chest + V(3.35, 0, 2.2), chest + V(3.45, 0, -1.2), hip + V(2.9, 0, 3.0)], [0.22, 0.4, 0.15], gold, 8)
    flesh('belt', [egg(hip + V(0.1, 0, 1.0), (2.8, 3.0, 0.8))], gold, 0.28, 1)
    ball('buckle', 1.0, hip + V(2.75, 0, 1.0), M['fire'], root(), seg=16)
    for s, ph in ((-1, 0), (1, 0.5)):
        f, up = leg_at(p + ph, 0.56)
        h = hip + V(0, s * 1.9, -0.3); foot = V(f * STRIDE['warlord'] / 4 - 0.3, s * 2.3, 1.1 + up * 2.2)
        k = knee(h, foot, 6.3, 6.2)
        flesh('leg', [bone(h, k, 2.0, 1.35), bone(k, foot, 1.3, 1.0)], M['dark'], 0.32, 3)
        flesh('greave', [bone(k + (foot - k) * 0.12, foot + V(0, 0, 0.5), 1.7, 1.45), bone(foot, foot + V(2.4, s * 0.35, -0.35), 1.35, 0.9)], iron, 0.3, 2)
        flesh('cuisse', [bone(h + (k - h) * 0.25, h + (k - h) * 0.72, 2.25, 1.85)], iron, 0.3, 2)
        horn([k + V(0.6, 0, -0.2), k + V(2.0, s * 0.3, 0.9), k + V(2.3, s * 0.4, 2.7)], [1.35, 0.8, 0.04], gold, 10)
        horn([foot + V(2.6, s * 0.35, -0.2), foot + V(4.3, s * 0.5, 0.3)], [0.8, 0.05], gold, 8)
        # Tasset plates over the thigh.
        blade([(0, -1.6), (0, 1.6), (4.0, 1.3), (5.2, 0), (4.0, -1.3)], 0.5, iron, hip + V(1.3, s * 2.4, 1.0), V(0.3 + 0.25 * f, s * 0.3, -1), V(-0.55, s * 1.0, 0))
    a = 14 * math.sin(p * math.tau)
    # An open claw, and a fist round the axe.
    sh = chest + V(-0.1, 4.6, 1.5); el = sh + swing(-14 - a, 0.55) * 5.0; ha = el + swing(24 - a, 0.18) * 4.6
    sh2 = chest + V(-0.1, -4.6, 1.5); el2 = sh2 + swing(-18 + a * 0.4, -0.6) * 5.0; hb = el2 + swing(76 + a * 0.4, -0.15) * 4.6
    for q, e, g, s in ((sh, el, ha, 1), (sh2, el2, hb, -1)):
        flesh('arm', [bone(q, e, 1.6, 1.15), bone(e, g, 1.2, 0.95), egg(g, (1.15, 1.1, 1.15))], skin, 0.3, 3)
        flesh('vambrace', [bone(e + (g - e) * 0.15, e + (g - e) * 0.75, 1.65, 1.4)], iron, 0.28, 2)
        horn([e + V(-0.4, 0, 0), e + V(-2.2, s * 0.8, 0.8)], [0.85, 0.04], gold, 8)
        # Shoulders in three plates, each with its horn.
        for k in range(3):
            c = q + V(0, s * (0.2 + 0.75 * k), 0.9 - 1.15 * k); r = 2.75 - 0.3 * k
            lathe('spaulder', [(0, r * 0.72), (r * 0.5, r * 0.62), (r * 0.88, r * 0.25), (r, -r * 0.2), (r * 0.9, -r * 0.2), (r * 0.8, r * 0.1)], iron if k else M['plate2'], root(), c, 26, (-s * math.radians(24 + 14 * k), 0, 0))
        horn([q + V(0, s * 0.8, 2.3), q + V(-0.3, s * 2.6, 4.2), q + V(-0.2, s * 2.7, 6.8)], [1.0, 0.72, 0.05], M['bone'], 10)
    for k in range(4):
        d = swing(24 - a + 30 * (k - 1.5) * 0.5, 0.25 + 0.16 * (k - 1.5)); horn([ha + d * 0.6, ha + d * 2.6 + V(0.3, 0, 0)], [0.42, 0.04], M['bone'] , 7)
    # The head: a horned skull of a helm with fire in it.
    flesh('head', [egg(head, (2.0, 1.9, 2.2)), bone(head + V(0.7, 0, -1.2), head + V(1.5, 0, -1.9), 1.35, 0.9)], skin, 0.26, 3)
    flesh('helm', [egg(head + V(-0.25, 0, 0.75), (2.25, 2.15, 1.95)), bone(head + V(1.7, 0, 1.0), head + V(2.35, 0, -0.75), 0.42, 0.24), bone(head + V(0.4, -1.95, 0.2), head + V(1.1, -1.65, -1.9), 0.55, 0.35), bone(head + V(0.4, 1.95, 0.2), head + V(1.1, 1.65, -1.9), 0.55, 0.35)], iron, 0.22, 2)
    eyes(head + V(1.98, 0, 0.0), 0.55, 0.85, M)
    for s in (-1, 1):
        horn([head + V(-0.2, s * 1.6, 1.3), head + V(-0.4, s * 4.0, 1.7), head + V(-0.3, s * 5.9, 3.8), head + V(0.6, s * 5.6, 7.0)], [1.15, 1.05, 0.75, 0.05], M['bone'], 14)
        horn([head + V(1.9, s * 0.75, -2.0), head + V(2.3, s * 0.85, -0.95)], [0.3, 0.03], M['bone'], 7)
    lathe('crown', [(2.2, 0), (2.4, 0), (2.4, 0.7), (2.2, 0.7)], gold, root(), head + V(-0.25, 0, 1.15), 24)
    # The cape, torn along its hem and swinging a beat late.
    rows = []
    for i in range(9):
        t = i / 8; row = []
        for j in range(11):
            u = j / 10 * 2 - 1
            wide = 4.4 + 2.6 * t
            sway = math.sin(p * math.tau - t * 2.2 + u * 1.3) * 1.3 * t
            back = 2.5 + 3.6 * t + 0.9 * t * math.sin(p * 2 * math.tau - t * 2) + 0.55 * math.sin(u * 7) * t - 1.9 * u * u * (1 - t * 0.4)
            drop = 17.5 * t + (1.7 * (j % 2) if i == 8 else 0)
            row.append(chest + V(-back, u * wide + sway, 2.7 - drop))
        rows.append(row)
    sheetof(rows, M['cape'])
    # The great axe, upright in his fist.
    d = V(0.02, -0.4, 0.92); d /= np.linalg.norm(d); x = V(1, 0.05, 0)
    horn([hb - d * 9.0, hb + d * 12.5], [0.46, 0.46], M['wood'], 10)
    top = hb + d * 9.6
    for s in (1, -1):
        blade([(-1.1, 0.4 * s), (-3.6, 4.6 * s), (-1.8, 5.9 * s), (0.8, 6.3 * s), (3.2, 5.5 * s), (4.6, 3.9 * s), (1.5, 0.4 * s)], 0.7, M['steel'], top, d, x)
        horn([top + d * -0.2 + x * 1.6 * s, top + d * 0.5 + x * 4.2 * s], [0.36, 0.12], M['fire'], 7)
    horn([hb + d * 12.0, hb + d * 15.4], [0.75, 0.04], M['steel'], 8)
    ball('pommel', 0.95, hb - d * 9.0, gold, root(), seg=14)


def dressing(kind):
    M = ink()
    if kind == 'scout': M.update(skin=material('skin', '#66c93a', 0.55, coat=0.15), red=material('red', '#d8342c', 0.6))
    if kind == 'sprinter': M.update(skin=material('skin', '#d2532a', 0.5, coat=0.15), mane=material('mane', '#ffc02e', 0.5, glow=3.0), eye=material('eye', '#fff0a0', 0.4, glow=8))
    if kind == 'brute': M.update(skin=material('skin', '#8f6fe0', 0.55, coat=0.15))
    if kind == 'warlord': M.update(skin=material('skin', '#d8352f', 0.5, coat=0.2), plate=material('plate', '#6b6190', 0.32, metal=0.4), plate2=material('plate2', '#8b80b4', 0.3, metal=0.4), cape=material('cape', '#c81a34', 0.75, through=0.15), fire=material('fire', '#ff8a1c', 0.5, glow=7))
    return M


VIEWS = {'down': -45, 'up': 45}
KINDS = dict(scout=scout, sprinter=sprinter, brute=brute, warlord=warlord)
if __name__ == '__main__':
    only = sys.argv[2:]
    some = [int(v) for v in os.environ.get('ONLY', '').split(',') if v] or range(FRAMES)
    for kind in KINDS:
        if only and kind not in only: continue
        scene(kind); M = dressing(kind)
        for k in some:
            fresh(); KINDS[kind](k / FRAMES, M)
            for view, turn in VIEWS.items():
                root().rotation_euler = (0, 0, math.radians(turn))
                shoot(os.path.join(OUT, f'{kind}-{view}-{k:02d}.png'))
    if not only or 'pack' in only:
        loops = {f'{k}{v.title()}': [f'{k}-{v}-{n:02d}' for n in range(FRAMES)] for k in KINDS for v in VIEWS}
        # Every kind has its own size of picture, so each is packed about its own spot.
        spots = {k: (SIZE[k][0] / 2 * SCALE, (SIZE[k][1] - SIZE[k][2]) * SCALE) for k in KINDS}
        pack(OUT, loops, os.path.join(HERE, '../../src/games/towerdefense/assets/horde.webp'), os.path.join(HERE, '../../src/games/towerdefense/sheet.ts'),
             origin=lambda name: spots[name.split('-')[0]], scale=SCALE, about='Line Hold: each marcher\'s picture', script='scripts/arcade/horde.py',
             extra='/** Units of ground a marcher covers in one turn of its loop. */\nexport const STRIDE = { ' + ', '.join(f'{k}: {v}' for k, v in STRIDE.items()) + ' } as const;\n')
