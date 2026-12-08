#!/usr/bin/env python3
# make-gym-voice.py  —  her voice in the gym: the "Ya!" of the game's old water finisher
#
# (8 Dec 2026. She asked for anime shouts ("ใส่เสียงแนวๆ anime … ย้ะ ย๊าาาาา … fire ball … explosion"), and got Gigi's,
# a professional voice from ElevenLabs' library, on every beat of the combo, the volley and the ultimate (#398). Heard,
# it was too much: "เสียงไม่ไหว นี่ ว่า มา ทำ ไอเดียใหม่ ไม่ ต้อง พูด ขนาดนี้ก็ได้ นะ"; asked, she wanted a soft breath on
# some beats only and a new voice, then named it: "เสียง น้ำ ของ เก่าเรา ดี มาก พูด แค่ ย๊า". Gigi's pieces were taken
# out; how they were made is in this file's history, #398.)
#
#   python3 tools/make-gym-voice.py        writes assets/audio/gym/voice-ya.mp3, and prints its top
#
# THE OLD WATER FINISHER: assets/audio/finish-1.mp3, the water combo's fourth cast in the game since 23 Nov 2026 (cut by
# tools/make-step-sounds.py from the clip she made with Gemini of a girl's four water casts). In its charge, before its
# burst (from 0.70 s), the girl's one rising "Ya!" (measured, no agent hears: a pitched cry from 0.42 to 0.60 s, its
# pitch rising from about 320 to 550 Hz, its overtones drawn plain in a spectrogram; under it the charge's low hum).
# Cut from 0.36 to 0.66 s, with what of the charge is under it (as she knows it), faded in over 15 ms and out over
# 40 ms, levelled as the gym's pieces are (its loudest 0.1 s between 120 Hz and 9 kHz at LOUD dB, a breath's level:
# "เบาๆ"), its peak under CEILING, mono.
# `top` (vfx-gym-sounds.js' PIECES, the same number) is the blow it comes before, as in the finisher: 0.34 s in, just
# after it ends, so she cries out as the blow is being made and the blow lands on its heels.
import os
import subprocess

import numpy as np
from scipy import ndimage, signal

SR = 48000
CEILING = -1.5                    # dB: no file's peak over this (an mp3 decoder overshoots a little)
LOUD = -17.0                      # dB, as the gym's pieces are measured (the fire's shot -17, its blow -15)
CUT = (0.36, 0.66)                # s of finish-1.mp3: the cry, before the burst
BLOW = 0.70                       # s of finish-1.mp3: its burst, the blow the cry comes before
HERE = os.path.dirname(os.path.abspath(__file__))
SOURCE = os.path.join(HERE, '..', 'assets', 'audio', 'finish-1.mp3')
OUT = os.path.join(HERE, '..', 'assets', 'audio', 'gym', 'voice-ya.mp3')


def read(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(np.float64)


def heard_rms(y):
    """Its loudest 0.1 s as a phone gives it (120 Hz to 9 kHz), as a level."""
    h = signal.sosfiltfilt(signal.butter(2, [120, 9000], 'bp', fs=SR, output='sos'), y)
    w = min(int(SR * 0.1), len(h))
    return np.sqrt(np.max(np.convolve(h ** 2, np.ones(w) / w, 'valid')))


def limit(y, ceil, look=0.004, release=0.10):
    """Its peaks under the ceiling by turning it down round them (tools/make-gym-sounds.py's, for one channel)."""
    pk = ndimage.maximum_filter1d(np.abs(y), size=2 * int(look * SR) + 1, mode='constant')
    need = np.minimum(1.0, ceil / np.maximum(pk, 1e-9))
    g = np.empty_like(need)
    a, cur = np.exp(-1.0 / (release * SR)), 1.0
    for i in range(len(need)):
        cur = min(need[i], 1.0 - (1.0 - cur) * a)
        g[i] = cur
    g = ndimage.uniform_filter1d(ndimage.minimum_filter1d(g, size=int(look * SR) + 1), size=int(look * SR) + 1)
    return y * g


def main():
    y = read(SOURCE)
    z = y[int(CUT[0] * SR):int(CUT[1] * SR)].copy()
    z = signal.sosfiltfilt(signal.butter(2, 45, 'hp', fs=SR, output='sos'), z)
    z *= 10 ** (LOUD / 20) / max(1e-9, heard_rms(z))
    z = limit(z, 10 ** (CEILING / 20))
    fin, fout = int(0.015 * SR), int(0.04 * SR)
    z[:fin] *= np.linspace(0, 1, fin)
    z[-fout:] *= np.linspace(1, 0, fout) ** 1.5
    for _ in range(3):
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f64le', '-ar', str(SR), '-ac', '1', '-i', '-',
                        '-codec:a', 'libmp3lame', '-b:a', '64k', '-map_metadata', '-1', OUT],
                       input=z.astype(np.float64).tobytes(), check=True)
        pk = np.max(np.abs(read(OUT)))
        if pk <= 10 ** (CEILING / 20) * 1.01:
            break
        z *= 10 ** (CEILING / 20) / pk
    back = read(OUT)
    print(f'  voice-ya  {len(z) / SR:.2f} s  top {BLOW - CUT[0]:.3f}  '
          f'{20 * np.log10(max(1e-9, heard_rms(back))):.1f} dB  peak {20 * np.log10(np.max(np.abs(back))):.1f} dB')


if __name__ == '__main__':
    main()
