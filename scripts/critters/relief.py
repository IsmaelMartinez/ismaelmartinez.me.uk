"""Noise and small sculpted things the ground and the landscapes share."""
import math
import numpy as np


def hash2(x, y, s=0):
    n = (x.astype('i8') * 73856093) ^ (y.astype('i8') * 19349663) ^ (s * 83492791)
    n = (n ^ (n >> 13)) * 1274126177 & 0xffffffff
    return ((n ^ (n >> 16)) & 0xffffff) / 0xffffff


def noise(x, y, s=0):
    xi, yi = np.floor(x), np.floor(y)
    u, v = x - xi, y - yi
    u, v = u * u * u * (u * (u * 6 - 15) + 10), v * v * v * (v * (v * 6 - 15) + 10)
    a, b = hash2(xi, yi, s), hash2(xi + 1, yi, s)
    c, d = hash2(xi, yi + 1, s), hash2(xi + 1, yi + 1, s)
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v


def fbm(x, y, s=0, octaves=5, gain=0.5):
    t, amp, tot = 0, 1, 0
    for o in range(octaves):
        t = t + amp * noise(x * 2 ** o + 17.3 * o, y * 2 ** o - 9.1 * o, s + o)
        tot += amp
        amp *= gain
    return t / tot


def cells(x, y, s=0):
    """Distance to the nearest and second nearest of a jittered lattice of points, and the nearest's id."""
    xi, yi = np.floor(x), np.floor(y)
    d1 = np.full(x.shape, 9.0)
    d2 = np.full(x.shape, 9.0)
    who = np.zeros(x.shape)
    for j in (-1, 0, 1):
        for i in (-1, 0, 1):
            gx, gy = xi + i, yi + j
            d = np.hypot(gx + hash2(gx, gy, s) - x, gy + hash2(gx, gy, s + 5) - y)
            near = d < d1
            d2 = np.where(near, d1, np.minimum(d2, d))
            who = np.where(near, hash2(gx, gy, s + 11), who)
            d1 = np.where(near, d, d1)
    return d1, d2, who


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    return np.asarray(a) * (1 - t) + np.asarray(b) * t


def grid(w, h):
    """Quads over a w by h lattice of vertices."""
    i = np.arange((h - 1) * w).reshape(h - 1, w)[:, :-1].ravel()
    return np.stack([i, i + 1, i + w + 1, i + w], 1)


def rock(seed, rough=0.28, seg=22):
    """A stone: a ball cut by planes, then worn. Returns unit vertices and quads."""
    g = np.random.default_rng(seed)
    u, v = np.meshgrid(np.linspace(0, 2 * math.pi, seg, endpoint=False), np.linspace(0.02, math.pi - 0.02, seg // 2 + 1))
    P = np.stack([np.cos(u) * np.sin(v), np.sin(u) * np.sin(v), np.cos(v)], -1).reshape(-1, 3)
    for _ in range(9):
        n = g.normal(size=3)
        n /= np.linalg.norm(n)
        d = P @ n
        at = g.uniform(0.62, 0.9)
        P = P - np.outer(np.maximum(d - at, 0) * 0.85, n)
    P = P * (1 + rough * (fbm(P[:, 0:1] * 2 + seed, P[:, 1:2] * 2 + P[:, 2:3] * 1.7, seed, 3) - 0.5))
    n = seg // 2 * seg
    i = np.arange(n)
    j = (i // seg) * seg + (i + 1) % seg
    return P, np.stack([i, i + seg, j + seg, j], 1)
