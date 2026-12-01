#!/usr/bin/env python3
"""make-serpent-sounds.py — the leaf serpent heard: her ElevenLabs takes made into the game's files.

  python3 tools/make-serpent-sounds.py --rumble A.mp3 B.mp3 --leaves C.mp3 D.mp3@5.8 --grind E.mp3 --hiss ... --roar ...
                                       --growl G.mp3 H.mp3 --breath F.mp3 --growl-low G.mp3 H.mp3
  → assets/audio/serpent/{rumble,leaves,grind,hiss,roar,growl,breath}.mp3, growl-low-1.mp3, growl-low-2.mp3
    (one left out: its file is left as it is)

(2 Dec 2026; the user: "หาเสียงอะไรมาใส่ให้มันดูเข้ากันดี". Six sounds for its coming out made with ElevenLabs' sound
effects for her, two takes of each; she liked every one: "ชอบหมดเลย เอามาเลเยอร์กันน่าจะดี". So a sound given two takes is
ITS TAKES LAID TOGETHER. Then, of the stone, its first take alone: "เอาเสียงหินตอนเปิดตัว อันนี้ดีกว่า". Then, for while
it is awake: "ขณะเล่นเกมอยากให้มีเสียงงูหายใจ ตอนเปิดปากก็ขู่เบา": its breath, made a loop (LOOPS), and a soft hiss; of
two takes of each she sent one. Then, of the hiss: "เอาเสียงขู่ออกดีกว่า เปลี่ยนเป็นเสียงคำรามต่ำๆ เวลาอ้าปาก": in its place
the low growl's two takes, each a file of its own (APART), cut short (CUT).)
Her takes are not kept in the repository (as the caves' and the boss hall's: tools/make-cave-sounds.py).
(needs ffmpeg with libmp3lame, numpy and scipy)

WHAT IS DONE to each sound
  1. Each take: from FROM s into it (TAKE@FROM; none: its start), cut to where it is first heard (ONSET dB under its
     loudest, KEEP s before that kept), so a sound's first moment is the moment serpent-sounds.js plays it at.
  2. Its takes brought to one loudness (their loudest 0.1 s), laid together from their first sound, the first a little
     to the left and the second a little to the right (SPREAD): one beast heard wide, not two.
  3. Under LOW Hz taken off (a phone gives nothing there, and it only eats the room the rest could be loud in), faded
     in and out (no click). One in LOOPS is not faded: its tail cut where it has died away (TAIL dB under its loudest)
     and its last XFADE s laid over its first (equal power), so its end runs on into its start; serpent-sounds.js plays
     it round and round from the first sound in the mp3 to its last (it skips the silence an mp3 has at its ends).
  4. Levelled as the boss hall's sounds are (tools/make-boss-sounds.py): its loudest 0.1 s brought to LOUD dB (plain,
     not weighted), turned down if its peak would be over CEILING (one in SOFT: its peaks rounded off instead); decoded
     again and made quieter if the mp3 came out over it. How loud each plays in the scene is serpent-sounds.js' (SERPENT_CUES: the mix, to tune by ear).
  5. MP3, stereo, at RATE.
  It prints each sound's length and its RISE (s from its start until it is within 6 dB of its loudest): what
  SERPENT_CUES' times are set by. Raise MADE in serpent-sounds.js after running it (phones keep the old files).
Nothing here was heard as it was made: only measured.
"""
import argparse, os, subprocess, sys
import numpy as np

NAMES = ['rumble', 'leaves', 'grind', 'hiss', 'roar', 'growl', 'breath', 'growl-low']
APART = {'growl-low'}        # each take a file of its own, NAME-1, NAME-2 ...: played one then another, not laid together
CUT = {'growl-low': 2.8}     # s: no longer than this from its first sound, its last 0.6 s faded out
LOOPS = {'breath'}
XFADE = 1.5                # s: a loop's end laid over its start
TAIL = 30                  # dB under its loudest: where a loop's tail is cut
SR = 44100
ONSET = {'rumble': 34, 'leaves': 30, 'grind': 30, 'hiss': 26, 'roar': 22, 'growl': 28, 'breath': 34, 'growl-low': 28}    # dB under its loudest
KEEP = 0.03                # s
SPREAD = 0.8               # the far side of each take (1: none)
LOW = 35                   # Hz
LOUD = {'rumble': -14.0, 'leaves': -17.0, 'grind': -19.0, 'hiss': -14.0, 'roar': -13.0, 'growl': -14.0, 'breath': -16.0, 'growl-low': -14.0}   # dB, its loudest 0.1 s
SOFT = {'leaves': -3.0, 'grind': -3.0, 'roar': -2.0}   # brought to its level, its peaks then rounded off toward this (dB):
                          # a crackle stood 18 to 23 dB over its loudest 0.1 s, so held under CEILING the grind came out
                          # 11 dB quieter than the rest; its level a little lower than the others' (LOUD), so the rounding
                          # is 3 to 7 dB, and it is heard as grit, as the boss hall's fire's crackle is
CEILING = -1.5             # dB
RATE = '96k'
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'audio', 'serpent')


def read(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'],
                         check=True, capture_output=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).astype(np.float64)


def levels(x, secs=0.1):
    """its level (dB, plain RMS of both sides) over windows of `secs`, a quarter of one apart; and that hop"""
    m = x.mean(axis=1)
    w = int(secs * SR); hop = w // 4
    c = np.concatenate(([0.0], np.cumsum(m * m)))
    idx = np.arange(0, max(1, len(m) - w), hop)
    rms = np.sqrt(np.maximum(0, (c[idx + w] - c[idx]) / w))
    return 20 * np.log10(rms + 1e-12), hop


def loudest(x):
    return float(levels(x)[0].max())


def onset(x, db):
    lv, hop = levels(x, 0.02)
    i = int(np.argmax(lv >= lv.max() - db)) * hop
    return max(0, i - int(KEEP * SR))


def highpass(x, hz):
    """four poles under hz, both sides"""
    from scipy.signal import butter, sosfilt
    return sosfilt(butter(4, hz, 'highpass', fs=SR, output='sos'), x, axis=0)


def encode(y, dst):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-i', '-',
                    '-c:a', 'libmp3lame', '-b:a', RATE, dst], input=y.astype(np.float32).tobytes(), check=True)


def make(name, specs, file=None):
    if name in APART and file is None:
        for k, spec in enumerate(specs):
            make(name, [spec], f'{name}-{k + 1}')
        return
    file = file or name
    layers = []
    for k, spec in enumerate(specs):
        path, _, frm = spec.partition('@')
        x = read(path)
        x = x[int(float(frm or 0) * SR):]
        x = x[onset(x, ONSET[name]):]
        if name in CUT:
            x = x[:int(CUT[name] * SR)].copy()
            fo = int(0.6 * SR); x[-fo:] *= np.linspace(1, 0, fo)[:, None]
        x = x * 10 ** ((LOUD[name] - loudest(x)) / 20)                            # (each take as loud as the others)
        if len(specs) > 1:
            x = x * (np.array([1.0, SPREAD]) if k % 2 == 0 else np.array([SPREAD, 1.0]))
        layers.append(x)
    n = max(len(x) for x in layers)
    y = np.zeros((n, 2))
    for x in layers:
        y[:len(x)] += x
    y = highpass(y, LOW)
    if name in LOOPS:
        lv, hop = levels(y)
        y = y[:int(np.nonzero(lv >= lv.max() - TAIL)[0][-1]) * hop + int(0.1 * SR)]          # (its tail, died away, cut)
        X = int(XFADE * SR); a = np.linspace(0, np.pi / 2, X)
        y[:X] = y[:X] * np.sin(a)[:, None] + y[-X:] * np.cos(a)[:, None]                  # (its end laid over its start)
        y = y[:-X]; n = len(y)
    else:
        fi, fo = int(0.008 * SR), min(int(0.15 * SR), n // 4)
        y[:fi] *= np.linspace(0, 1, fi)[:, None]
        y[n - fo:] *= np.linspace(1, 0, fo)[:, None]
    g = LOUD[name] - loudest(y)
    peak = 20 * np.log10(np.abs(y).max() + 1e-12)
    if name in SOFT:                                                              # (tools/make-boss-sounds.py's own rounding)
        y = y * 10 ** (g / 20)
        c = 10 ** (SOFT[name] / 20)
        a = np.abs(y)
        y = np.sign(y) * np.where(a < c * 0.5, a, c * 0.5 + c * 0.5 * np.tanh((a - c * 0.5) / (c * 0.5)))
    else:
        if peak + g > CEILING:
            g = CEILING - peak
        y = y * 10 ** (g / 20)
    os.makedirs(OUT, exist_ok=True)
    dst = os.path.join(OUT, f'{file}.mp3')
    for _ in range(3):                                                            # (an mp3 decoder overshoots a little)
        encode(y, dst)
        over = 20 * np.log10(np.abs(read(dst)).max() + 1e-12) - CEILING
        if over <= 0:
            break
        y = y * 10 ** (-(over + 0.1) / 20)
    lv, hop = levels(y)
    rise = int(np.argmax(lv >= lv.max() - 6)) * hop / SR
    print('%-11s %5.2f s  rise %4.2f s  loud %6.1f dB  peak %5.1f dB  %4d kB  (%d takes)' % (
        file, n / SR, rise, loudest(y), 20 * np.log10(np.abs(read(dst)).max() + 1e-12), os.path.getsize(dst) // 1024, len(specs)))


def main():
    ap = argparse.ArgumentParser(description='the leaf serpent heard: her takes made into the game\'s files')
    for nm in NAMES:
        ap.add_argument(f'--{nm}', nargs='+', metavar='TAKE[@FROM]', dest=nm.replace('-', '_'))
    a = ap.parse_args()
    done = False
    for nm in NAMES:
        if getattr(a, nm.replace('-', '_')):
            make(nm, getattr(a, nm.replace('-', '_'))); done = True
    if not done:
        ap.print_help(); sys.exit(1)


if __name__ == '__main__':
    main()
