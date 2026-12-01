#!/usr/bin/env python3
"""make-serpent-sounds.py — the leaf serpent's coming out, heard: her ElevenLabs takes made into the game's files.

  python3 tools/make-serpent-sounds.py --rumble A.mp3 --leaves B.mp3 --grind C.mp3 --hiss D.mp3 --roar E.mp3 --growl F.mp3
  → assets/audio/serpent/{rumble,leaves,grind,hiss,roar,growl}.mp3   (any left out: that file is left as it is)

(2 Dec 2026; the user: "หาเสียงอะไรมาใส่ให้มันดูเข้ากันดี"; the takes made with ElevenLabs' sound effects for her, she
picked one of two of each.) What it does to each, so serpent-sounds.js can play it at the moment it is due:
  - starts it where it is first heard: the silence before it cut, but a few hundredths kept (a take's first sound is
    at its time in SERPENT_CUES, not some way after it); the roar and the hiss from where they rise, sharper
  - all of them as loud as one another (loudness, EBU R128), so the cues' own gains are all that sets the mix
  - a short fade in and out (no click), one file each, mp3 stereo
Her takes are not kept in the repo (as the caves' sounds: tools/make-cave-sounds.py). Raise MADE in serpent-sounds.js
after running it, so phones fetch the files anew.
"""
import argparse, os, subprocess, sys
import numpy as np

NAMES = ['rumble', 'leaves', 'grind', 'hiss', 'roar', 'growl']
SR = 44100
# from how far under its loudest a take is taken to have begun (dB); the voice's takes sharper
ONSET = {'rumble': 34, 'leaves': 30, 'grind': 30, 'hiss': 22, 'roar': 20, 'growl': 28}
KEEP = 0.03          # s of what comes before that kept
LUFS = -16           # all as loud as one another
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'audio', 'serpent')


def read(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'],
                         check=True, capture_output=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).copy()


def onset(x, db):
    env = np.abs(x).max(axis=1)
    k = int(0.01 * SR)
    env = np.convolve(env, np.ones(k) / k, mode='same')                     # (a hundredth of a second's level)
    i = int(np.argmax(env >= env.max() * 10 ** (-db / 20)))
    return max(0, i - int(KEEP * SR))


def make(name, src):
    x = read(src)
    x = x[onset(x, ONSET[name]):]
    n = len(x)
    fi, fo = int(0.008 * SR), min(int(0.08 * SR), n // 4)
    x[:fi] *= np.linspace(0, 1, fi)[:, None]
    x[n - fo:] *= np.linspace(1, 0, fo)[:, None]
    os.makedirs(OUT, exist_ok=True)
    dst = os.path.join(OUT, f'{name}.mp3')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-i', '-',
                    '-af', f'loudnorm=I={LUFS}:TP=-1.5:LRA=11', '-ar', str(SR), '-c:a', 'libmp3lame', '-b:a', '128k', dst],
                   input=x.astype(np.float32).tobytes(), check=True)
    print(f'{name}: {os.path.basename(src)} -> {os.path.relpath(dst)} ({n / SR:.2f} s, from {len(read(src)) / SR - n / SR:.2f} s in)')


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    for nm in NAMES:
        ap.add_argument(f'--{nm}', metavar='FILE')
    a = ap.parse_args()
    any_ = False
    for nm in NAMES:
        f = getattr(a, nm)
        if f:
            make(nm, f); any_ = True
    if not any_:
        ap.print_help(); sys.exit(1)


if __name__ == '__main__':
    main()
