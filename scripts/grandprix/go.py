#!/usr/bin/env python3
"""The crew's "Go!": a man shouting it (theuncertainman, CC BY 4.0, credited in the game, CREDITS.md and NOTICES.txt), made into a crew.

His "Go! Go! Go!" sits at about 420 Hz, which over an engine is heard as a squeal. So it is brought down to a grown man's shout grain by
grain (TD-PSOLA), which leaves the formants, and so the word, as they were: a voice is never played slower or faster to change its pitch.
The crew is the same man several times, each a little bigger or smaller, a few hundredths apart, driven hard and with the pit wall's echo.

Needs numpy and ffmpeg.   python3 -I scripts/grandprix/go.py [cache folder]
"""
import os, subprocess, sys, tempfile, urllib.request
import numpy as np

SR = 44100
SOURCE = 'https://cdn.freesound.org/previews/402/402644_6492957-hq.mp3'  # https://freesound.org/people/theuncertainman/sounds/402644/
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/games/grandprix/assets/crew')
# Where each of his three words is, seconds.
TAKES = [(0.735, 1.18), (1.275, 1.68), (1.775, 2.27)]


def decode(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], check=True, capture_output=True).stdout
    return np.frombuffer(raw, np.float32).astype(float)


def periods(x):
    """The length of a cycle every 5 ms, samples; 0 where there is no voice."""
    hop, n = int(0.005 * SR), int(0.03 * SR)
    out = []
    for i in range(0, len(x), hop):
        f = x[max(0, i - n // 2):i + n // 2]
        f = f - f.mean()
        spec = np.fft.rfft(f, 2 * n)
        r = np.fft.irfft(np.abs(spec) ** 2)
        lo, hi = SR // 560, SR // 300
        k = lo + int(np.argmax(r[lo:hi]))
        out.append(k if r[k] > 0.3 * r[0] > 0 else 0)
    return np.array(out), hop


def lower(x, hz):
    """The same word at another pitch: one grain of two cycles from each mark, laid down further apart, and as long as it was."""
    t, hop = periods(x)
    voiced = t[t > 0]
    usual = float(np.median(voiced))
    ratio = hz / (SR / usual)
    period = lambda i: t[min(len(t) - 1, i // hop)] or usual
    marks = [int(np.argmax(x[:int(usual)]))]
    while marks[-1] + 1.2 * period(marks[-1]) + 1 < len(x):
        p = period(marks[-1])
        a, b = int(marks[-1] + 0.85 * p), int(marks[-1] + 1.15 * p) + 1
        marks.append(a + int(np.argmax(x[a:b])))
    marks = np.array(marks)
    out = np.zeros(len(x))
    at = float(marks[0])
    while at < len(x):
        m = int(marks[np.argmin(np.abs(marks - at))])
        p = period(m)
        half = int(max(p, 0.75 * p / ratio))
        a, b = max(0, m - half), min(len(x), m + half)
        grain = x[a:b] * np.hanning(2 * half)[a - (m - half):2 * half - ((m + half) - b)]
        c = int(at) - (m - a)
        grain = grain[max(0, -c):len(out) - c]
        out[max(0, c):max(0, c) + len(grain)] += grain
        at += p / ratio if t[min(len(t) - 1, m // hop)] else p
    return out


def word(source, take, hz, body=1.0, long=None):
    """One of his words by a man of another size (`body` under 1 is a bigger one), at so many hertz."""
    a, b = TAKES[take]
    x = source[int(a * SR):int(b * SR)]
    # Another chest: everything in the mouth moves with it, and the pitch is then put where it is wanted.
    x = np.interp(np.arange(0, len(x) - 1, body), np.arange(len(x)), x)
    x = lower(x, hz)
    loud = np.flatnonzero(np.abs(x) > 0.06 * np.abs(x).max())
    x = x[max(0, loud[0] - int(0.004 * SR)):]
    x = x[:int(long * SR)] if long else x
    away, rise = int(0.07 * SR), int(0.004 * SR)
    x = x.copy()
    x[-away:] *= np.linspace(1, 0, away)
    x[:rise] *= np.linspace(0, 1, rise)
    return x / np.abs(x).max()


def crew(parts, last):
    out = np.zeros(int(last * SR))
    for at, x, level in parts:
        i = int(at * SR)
        x = x[:len(out) - i]
        out[i:i + len(x)] += level * x
    return out


def shape(x):
    """Driven as a voice at the top of itself is, nothing below what a small speaker has, more of where the words are told apart, and the wall behind."""
    f = np.fft.rfft(x)
    hz = np.fft.rfftfreq(len(x), 1 / SR)
    low = (hz / 330) ** 4
    band = (low / (1 + low)) / (1 + (hz / 4200) ** 6) * (1 + 2.4 * np.exp(-((np.log2((hz + 1) / 2000)) ** 2) / 0.7))
    x = np.fft.irfft(f * band, len(x))
    x = np.tanh(3.2 * x / np.abs(x).max())
    for late, level in ((0.043, 0.2), (0.089, 0.09)):
        n = int(late * SR)
        x[n:] += level * x[:-n].copy()
    away = int(0.03 * SR)
    x[-away:] *= np.linspace(1, 0, away)
    return x / np.abs(x).max() * 0.97


def lines(s):
    # Perfect: three of them, all at it, "Go! Go! Go!".
    great = []
    for n, (at, take, up) in enumerate([(0, 0, 1.0), (0.31, 1, 1.04), (0.62, 2, 1.08)]):
        long = 0.3 if n < 2 else 0.42
        # All on the same one of his words, and all but together: further apart, and the "g" of it is lost among three.
        great += [(at, word(s, take, 280 * up, 1.0, long), 1), (at + 0.008, word(s, take, 232 * up, 0.94, long), 0.6), (at + 0.014, word(s, take, 315 * up, 1.04, long), 0.35)]
    yield 'perfect', crew(great, 1.15)
    # An ordinary one: two men, twice.
    good = []
    for at, take, up in [(0, 1, 1.0), (0.32, 0, 1.05)]:
        good += [(at, word(s, take, 265 * up, 0.96, 0.31 if not at else 0.4), 1), (at + 0.01, word(s, take, 222 * up, 0.92, 0.31), 0.55)]
    yield 'good', crew(good, 0.82)
    # A poor one: one man, once, and no great joy in it.
    yield 'poor', crew([(0, word(s, 0, 240, 0.92), 1)], 0.5)
    # Kept waiting: one man, twice, with no time to lose.
    yield 'held', crew([(0, word(s, 2, 300, 1.0, 0.25), 1), (0.25, word(s, 1, 320, 1.0, 0.38), 1)], 0.68)


def main():
    cache = sys.argv[1] if len(sys.argv) > 1 else tempfile.mkdtemp()
    os.makedirs(cache, exist_ok=True)
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(cache, 'go.mp3')
    if not os.path.exists(path):
        urllib.request.urlretrieve(SOURCE, path)
    source = decode(path)
    for name, x in lines(source):
        pcm = shape(x).astype(np.float32).tobytes()
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '64k', os.path.join(OUT, f'go-{name}.mp3')], input=pcm, check=True)


main()
