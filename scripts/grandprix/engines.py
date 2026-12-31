"""The engines: loops cut from recordings of real Formula 1 cars. Not run in CI; needs numpy, scipy, curl and ffmpeg.

    python3 scripts/grandprix/engines.py [cache folder]

Writes src/games/grandprix/assets/engines/{v8,v10,v12,barks}.mp3 and src/games/grandprix/engines.data.ts.

Sources (credited in the game, CREDITS.md and NOTICES.txt):
  V8, and every engine's idle: rfhache, freesound.org sound 101338, a practice start of 2008, CC BY 4.0
  V10: Heigh-hoo, freesound.org sound 14829, Suzuka 2003, CC0
  V12: Heigh-hoo, freesound.org sound 14830, Suzuka 2003, CC0. It is a V10: no free recording of a V12 was found, so
       its real exhaust pulses are put six to a cycle instead of five and played at a V12's pitch
  Barks (changes down, lifting off): Chris Weaver for radio aporee, archive.org aporee_33732_38802, Silverstone 2012,
       public domain
What is fetched from Freesound is its public preview, which has the sound's own licence.

How: the engine's note is followed through the recording and the recording resampled so that the note holds still, which
also takes the Doppler shift out. "Pulse domain" below is that: PER samples to each firing of one bank of cylinders. A
stretch whose ends match is closed into a loop, and the same loop is played at several revs, each time with its tone
colour brought to what cars passing close by measured. So pitch rises without the car turning into a toy, and since the
loops of a kind are the same cycles they fade into one another without cancelling.
"""
import json
import os
import subprocess
import sys
import tempfile

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, fftconvolve, firwin, sosfiltfilt

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..'))
OUT = os.path.join(ROOT, 'src/games/grandprix/assets/engines')
DATA = os.path.join(ROOT, 'src/games/grandprix/engines.data.ts')
CACHE = sys.argv[1] if len(sys.argv) > 1 else tempfile.mkdtemp()
URLS = {
    'v8': 'https://cdn.freesound.org/previews/101/101338_201367-hq.mp3',
    'v10': 'https://cdn.freesound.org/previews/14/14829_21830-hq.mp3',
    'v12': 'https://cdn.freesound.org/previews/14/14830_21830-hq.mp3',
    'barks': 'https://archive.org/download/aporee_33732_38802/F1CarsatcornerSilverstoneJuly2012.flac',
}
R = 44100
PER = 192
BANK = {8: 4, 10: 5, 12: 6}
BANDS = [('on', (5600, 8200, 11000, 13600)), ('off', (6200, 9400, 13000)), ('idle', (4200,))]
# Tone colour in dB at these frequencies: on power, and what is lost by lifting off (from one car heard to arrive and brake).
HZ = [60, 150, 300, 450, 600, 900, 1200, 1800, 2400, 3600, 4800, 7200, 9600, 14000, 20000]
ON = {
    8: [-14, -5, -2, 0, -1, -4, -6, -9, -11, -15, -18, -22, -26, -32, -42],
    10: [-14, -6, -4, -1, 0, -1, -3, -6, -9, -12, -15, -18, -22, -28, -40],
    # The brightest of them: that is what one hears first in a V12.
    12: [-17, -11, -8, -5, -1, 0, -1, -2, -3.5, -6, -9, -14, -20, -27, -40],
}
LIFT = [1, 2, 2, 1, -2, -5, -6, -8, -9, -10, -11, -12, -12, -13, -14]
OFF = {c: [a + b for a, b in zip(ON[c], LIFT)] for c in ON}


def recording(name):
    os.makedirs(CACHE, exist_ok=True)
    wav = os.path.join(CACHE, name + '.wav')
    if not os.path.exists(wav):
        raw = os.path.join(CACHE, name + '.src')
        if not os.path.exists(raw):
            subprocess.run(['curl', '-fsSL', '-m', '180', '-o', raw + '.part', URLS[name]], check=True)
            os.replace(raw + '.part', raw)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', raw, '-ar', str(R), '-c:a', 'pcm_s16le', wav], check=True)
    x = wavfile.read(wav)[1] / 32768
    return x.mean(1) if x.ndim > 1 else x


def highpass(x, hz):
    return sosfiltfilt(butter(4, hz, 'high', fs=R, output='sos'), x)


def stretch(name, a, b, hz):
    x = recording(name)
    pad, i, j = int(0.25 * R), int(a * R), int(b * R)
    return highpass(x[max(0, i - pad):j + pad], hz)[min(i, pad):][:j - i]


def track(x, lo, hi, orders, step=0.01, size=4096, jump=0.03):
    """The best path through the spectrogram for a note with lines at `orders`: Hz for every sample."""
    hop, wide = int(step * R), 8 * size
    at = range(0, len(x) - size, hop)
    S = np.array([np.log(abs(np.fft.rfft(x[i:i + size] * np.hanning(size), wide)) + 1e-3) for i in at])
    S -= np.array([np.convolve(s, np.ones(401) / 401, 'same') for s in S])
    notes = np.exp(np.arange(np.log(lo), np.log(hi), 0.002))
    L = np.zeros((len(S), len(notes)))
    for order, weight in orders:
        L += weight * S[:, np.minimum((notes * order / (R / wide)).astype(int), S.shape[1] - 1)]
    K = int(jump / 0.002)
    cost = np.abs(np.arange(-K, K + 1)) * 0.002 * 20
    best, back = L[0].copy(), []
    for row in L[1:]:
        W = np.lib.stride_tricks.sliding_window_view(np.pad(best, K, constant_values=-1e9), 2 * K + 1) - cost
        back.append(W.argmax(1) - K)
        best = W.max(1) + row
    k = best.argmax()
    path = [k]
    for b in back[::-1]:
        k = k + b[k]
        path.append(k)
    return np.interp(np.arange(len(x)), np.array(at) + size / 2, notes[path[::-1]])


def refine(x, f, bw=20, rounds=3):
    """The note's own phase corrects the path."""
    h = firwin(2 * int(R / bw) + 1, bw, fs=R)
    short = np.ones(int(0.02 * R)) / int(0.02 * R)
    for _ in range(rounds):
        z = x * np.exp(-2j * np.pi * np.cumsum(f) / R)
        z = fftconvolve(fftconvolve(z, h, 'same'), h, 'same')
        d = np.angle(z[1:] * np.conj(z[:-1])) * R / (2 * np.pi)
        w = abs(z[1:]) ** 2
        d = np.convolve(d * w, short, 'same') / (np.convolve(w, short, 'same') + 1e-20)
        f = f + np.clip(np.append(d, d[-1]), -2, 2)
    return f


def pulses(name, a, b, lo, hi, sub, hz=90, slow=0.25):
    """Seconds a to b of a recording in the pulse domain, its slow swells levelled and its flutter left in."""
    x = stretch(name, a, b, hz)
    lines = [(1, 2), (2, 2), (3, 1), (4, 0.7)] + [(k / sub, 0.45) for k in range(1, 2 * sub) if k % sub]
    f = refine(x, track(x, lo, hi, lines))
    c = np.cumsum(f) / R
    at = np.interp(np.arange(np.ceil(c[0]), c[-1], 1 / PER), c, np.arange(len(x)))
    fine = np.zeros(len(x) * 2 + 1, complex)
    X = np.fft.rfft(x)
    fine[:len(X)] = X
    y = np.interp(at * 4, np.arange(len(x) * 4), np.fft.irfft(fine, len(x) * 4) * 4)
    e = int(0.05 * f.mean()) * PER
    y = y[e:len(y) - e]
    n = int(slow * f.mean()) * PER
    w = np.hanning(n | 1)
    w /= w.sum()
    return y / np.sqrt(fftconvolve(np.pad(y * y, n, 'reflect'), w, 'same')[n:-n].clip(1e-14))


def like(a, b):
    return (a @ b) / np.sqrt((a @ a) * (b @ b) + 1e-20)


def fade(a, b):
    """From a to b at one level, whatever the two have in common."""
    r = 0.5 - 0.5 * np.cos(np.pi * (np.arange(len(a)) + 0.5) / len(a))
    c = np.clip(like(a, b), 0, 1)
    return (a * (1 - r) + b * r) / np.sqrt(r * r + (1 - r) ** 2 + 2 * c * r * (1 - r))


def join(a, b, sub, over=10):
    F = over * PER
    s = max(range(0, sub * 4 * PER, PER), key=lambda s: like(a[-F:], b[s:s + F]))
    return np.concatenate([a[:-F], fade(a[-F:], b[s:s + F]), b[s + F:]])


def clean(y, sub):
    """Treble only: each pulse blended a little with its neighbours, which takes 4 dB off the wind and leaves the notes."""
    low = sosfiltfilt(butter(3, 2.4, 'low', fs=PER, output='sos'), y)
    h = y - low
    return (low + 0.72 * h + 0.14 * (np.roll(h, PER) + np.roll(h, -PER)))[2 * PER * sub:-2 * PER * sub]


def regroup(y, sub, to):
    """Whole runs of one engine's real pulses in cycles of another's."""
    h = PER // 2
    out, c = y[:to * PER + h], 1
    while True:
        s = int(round(c * to / sub)) * sub * PER
        if s + to * PER + h > len(y):
            return out
        b = y[s - h:s + to * PER + h]
        out = np.concatenate([out[:-2 * h], fade(out[-2 * h:], b[:2 * h]), b[2 * h:]])
        c += 1


def loop(y, sub, most, over=12, spare=2):
    """The stretch of whole cycles whose ends match best, closed on itself, with the note starting at nought."""
    F = over * PER
    most = min(most, len(y) // PER - over - spare) // sub * sub
    _, s, L = max((like(y[s:s + F], y[s + L:s + L + F]), s, L)
                  for L in range(int(most * 0.8) // sub * sub * PER, most * PER + 1, sub * PER) for s in range(0, len(y) - L - F, PER))
    z = y[s:s + L].copy()
    z[:F] = fade(y[s + L:s + L + F], y[s:s + F])
    turn = np.angle(np.fft.rfft(z)[L // PER]) + np.pi / 2
    return np.roll(z, int(round(turn / (2 * np.pi) * PER)))


def tune(z, hz, colour, most=14):
    """The loop played with its note at hz, its tone colour brought to the wanted one at every moment."""
    n = int(round(len(z) / PER / hz * R))
    X, Y = np.fft.rfft(z), np.zeros(n // 2 + 1, complex)
    m = min(len(X), len(Y))
    Y[:m] = X[:m]
    y = np.fft.irfft(Y, n) * n / len(z)
    size = 2048
    count = max(1, round(n / 512))
    hop = n / count
    w = np.sqrt(np.hanning(size + 1)[:size])
    f = np.fft.rfftfreq(size, 1 / R)
    round_ = np.tile(y, 3 + 2 * size // n)
    base = n * (1 + size // n)
    S = np.array([np.fft.rfft(round_[base + int(i * hop) - size // 2:][:size] * w) for i in range(count)])
    # Smoothed round the loop in time and along a log axis in frequency.
    t = np.minimum(np.arange(count), count - np.arange(count)) * hop / R
    g = np.exp(-0.5 * (t / 0.35) ** 2)
    g /= g.sum()
    P = np.fft.ifft(np.fft.fft(abs(S) ** 2, axis=0) * np.fft.fft(g)[:, None], axis=0).real
    octave = np.log2(np.maximum(f, 20))
    W = np.exp(-0.5 * ((octave[:, None] - octave[None]) / 0.35) ** 2) * (f[None] > 50)
    W /= W.sum(1, keepdims=True)
    G = np.interp(np.log(np.maximum(f, 20)), np.log(HZ), colour)[None] - 10 * np.log10(P @ W.T + 1e-20)
    ref = G[:, (f > 300) & (f < 1500)].mean(1, keepdims=True)
    G = ref + np.clip(G - ref, -30, most)
    G[:, f < 55] = -80
    S *= 10 ** (G / 20)
    out = np.zeros(n)
    for i in range(count):
        np.add.at(out, (int(i * hop) - size // 2 + np.arange(size)) % n, np.fft.irfft(S[i], size) * w)
    return out / out.std()


def write(name, x):
    """A tick 20 ms in is what the game finds its place by, whatever a decoder puts in front."""
    x = np.concatenate([np.zeros(int(0.05 * R)), x])
    x[int(0.02 * R)] = 0.9
    wav = os.path.join(CACHE, name + '-out.wav')
    wavfile.write(wav, R, (x * 32767).astype('<i2'))
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-map_metadata', '-1', '-ac', '1', '-b:a', '96k', os.path.join(OUT, name + '.mp3')], check=True)


LEAD = int(0.05 * R) - int(0.02 * R)


def engine(c, on, off, idle):
    sub, pad = BANK[c], int(0.05 * R)
    kinds = {'on': (loop(on, sub, {8: 900, 10: 1150, 12: 1380}[c]), ON), 'off': (loop(off, sub, 720), OFF), 'idle': (loop(idle, sub, 400, 6, 4), OFF)}
    parts, rows, t = [], [], LEAD
    for kind, revs in BANDS:
        z, colour = kinds[kind]
        for rpm in revs:
            y = tune(z, rpm / 60 * c / 4, colour[c]) * 0.17
            y = np.where(abs(y) > 0.6, np.sign(y) * (0.6 + 0.35 * np.tanh((abs(y) - 0.6) / 0.35)), y)
            # Some of itself round both ends, or the codec would hear a gap at the join.
            parts += [y[-pad:], y, y[:pad]]
            rows.append({'kind': kind, 'rpm': rpm, 'start': t + pad, 'length': len(y), 'cycles': len(z) // PER // sub})
            t += len(y) + 2 * pad
    write(f'v{c}', np.concatenate(parts))
    return rows


def barks():
    x = highpass(recording('barks')[88 * R:116 * R], 160)
    treble = highpass(x, 1500)
    w = np.hanning(int(0.006 * R) | 1)
    w /= w.sum()
    parts, rows, t, n, gap = [], [], LEAD, int(0.17 * R), 882
    for a in (90.0, 90.28, 90.58, 90.9, 113.47, 114.0):
        i = int((a - 88 - 0.04) * R)
        e = np.sqrt(fftconvolve(treble[i:i + int(0.2 * R)] ** 2, w, 'same').clip(1e-12))
        s = i + np.argmax(e > 0.45 * e.max()) - int(0.004 * R)
        y = x[s:s + n].copy()
        y[:88] *= np.linspace(0, 1, 88)
        y *= np.minimum(1, np.exp(-(np.arange(n) / R - 0.09) / 0.03))
        parts += [y / abs(y).max() * 0.8, np.zeros(gap)]
        rows.append({'start': t, 'length': n})
        t += n + gap
    write('barks', np.concatenate(parts))
    return rows


def main():
    os.makedirs(OUT, exist_ok=True)
    v8 = join(pulses('v8', 18.17, 19.6, 280, 640, 4), pulses('v8', 19.75, 20.68, 380, 640, 4), 4)
    held = pulses('v8', 13.1, 16.25, 540, 600, 4)
    idle = pulses('v8', 9.0, 12.2, 130, 190, 4, hz=60, slow=0.5)
    v10 = clean(pulses('v10', 1.7, 4.2, 560, 830, 5, slow=0.15), 5)
    v12 = regroup(clean(pulses('v12', 1.75, 5.3, 560, 960, 5, slow=0.15), 5), 5, 6)
    loops = {8: engine(8, v8, held, idle), 10: engine(10, v10, v10, regroup(idle, 4, 5)), 12: engine(12, v12, v12, regroup(idle, 4, 6))}
    show = lambda q: '{ ' + ', '.join(f"{k}: '{v}'" if isinstance(v, str) else f'{k}: {v}' for k, v in q.items()) + ' }'
    rows = lambda list_, by: (',\n').join(by + show(q) for q in list_)
    with open(DATA, 'w') as f:
        f.write('/** Written by scripts/grandprix/engines.py: where each loop is in its file, in samples at `RATE` from the tick at its start. */\n')
        f.write("import type { Bark, Cylinders, Loop } from './engines';\n\n")
        f.write(f'export const RATE = {R};\n')
        f.write('export const LOOPS: Record<Cylinders, readonly Loop[]> = {\n')
        f.write(',\n'.join(f"  {c}: [\n{rows(q, '    ')}\n  ]" for c, q in loops.items()))
        f.write('\n};\nexport const BARKS: readonly Bark[] = [\n' + rows(barks(), '  ') + '\n];\n')
    print(json.dumps({n: os.path.getsize(os.path.join(OUT, n)) for n in sorted(os.listdir(OUT))}))


if __name__ == '__main__':
    main()
