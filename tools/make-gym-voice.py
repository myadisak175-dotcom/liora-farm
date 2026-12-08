#!/usr/bin/env python3
# make-gym-voice.py  —  her voice in the gym: the "Ya!" of the game's old water finisher, and her breaths before it
#
# (8 Dec 2026. She asked for anime shouts ("ใส่เสียงแนวๆ anime … ย้ะ ย๊าาาาา … fire ball … explosion"), and got Gigi's,
# a professional voice from ElevenLabs' library, on every beat of the combo, the volley and the ultimate (#398). Heard,
# it was too much: "เสียงไม่ไหว นี่ ว่า มา ทำ ไอเดียใหม่ ไม่ ต้อง พูด ขนาดนี้ก็ได้ นะ"; asked, she wanted a soft breath on
# some beats only and a new voice, then named it: "เสียง น้ำ ของ เก่าเรา ดี มาก พูด แค่ ย๊า". Gigi's pieces were taken
# out; how they were made is in this file's history, #398. Then, of the "Ya!" alone: "อันนี้ ดี เพิ่ม เสียงจังหวะ อื่น
# อีก ได้ไหม ทำ เป็น เสียงหายใจแนวๆ อื่น": the breaths, below.)
#
#   python3 tools/make-gym-voice.py              writes assets/audio/gym/voice-ya.mp3, from the game's own finisher
#   python3 tools/make-gym-voice.py --takes DIR  writes the breaths (assets/audio/gym/voice-fu-1.mp3 …) from her
#                                                ElevenLabs takes in DIR, each named GENERATION_ID.mp3 (they are not
#                                                in the repo: run it where they are, or download them from the flow)
# Each prints its pieces and their tops: vfx-gym-sounds.js' PIECES has the same numbers.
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
#
# THE BREATHS: on the combo's first three beats, a breath on each, each beat its own kind, rising to the cry: a soft
# closed "fu" (beat 1), a crisp "hup" (2), an open "ha" (3), then the "Ya!" (4). Two takes of each, heard in turn.
# ElevenLabs' sound effects (eleven_text_to_sound_v3, on her flow flaD0TZRnGFNkKWnmRqj, four takes a prompt; asked first
# for a girl's breaths, which its own filter refused, nothing charged):
#   fu   Adult female fighter's quick sharp breath out "fuh!" as she swings a staff, light high voice, video game
#        combat voice, close-mic, dry
#   hup  Adult female fighter's quick light "hup!" as she leaps into an attack, light high voice, video game combat
#        voice, close-mic, dry
#   ha   Adult female fighter's short sharp battle kiai "hah!" as she throws a punch, light high voice, video game
#        combat voice, close-mic, dry
#   (and a nasal "hm!", not kept: its pitch fell to 160-210 Hz at its end, a growl under the cry's.)
# Measured, no agent hears (pitch by autocorrelation, every 10 ms; loudness; a coarse spectrogram): kept, the two of
# each kind whose pitch sits with the cry's (520 to 550 Hz) and that hold one breath, no more:
#   fu   pitch 500 to 600 Hz, nearly all of it under 1.1 kHz (lips closed), 0.15 s
#   hup  breath to 5 kHz on its onset, then its voice, rising 400 to 520 Hz and held, 0.1 s (the four takes alike)
#   ha   a breathed "h" for 50 to 80 ms, then its voice at 490 to 650 Hz, 0.1 s; cut before its pitch falls away
# Each cut round its breath, high-passed at 80 Hz, levelled under the cry (BREATH_LOUD, rising to its -17 dB), faded
# in over 6 ms and out over 50 ms, its peak under CEILING. Its `top` is its attack (the moment it first reaches half
# its loudest): said on the beat's blow, she breathes out as the cast leaves her hand.
import os
import subprocess
import sys

import numpy as np
from scipy import ndimage, signal

SR = 48000
CEILING = -1.5                    # dB: no file's peak over this (an mp3 decoder overshoots a little)
LOUD = -17.0                      # dB, as the gym's pieces are measured (the fire's shot -17, its blow -15)
CUT = (0.36, 0.66)                # s of finish-1.mp3: the cry, before the burst
BLOW = 0.70                       # s of finish-1.mp3: its burst, the blow the cry comes before
HERE = os.path.dirname(os.path.abspath(__file__))
SOURCE = os.path.join(HERE, '..', 'assets', 'audio', 'finish-1.mp3')
GYM = os.path.join(HERE, '..', 'assets', 'audio', 'gym')
OUT = os.path.join(GYM, 'voice-ya.mp3')

BREATH_LOUD = {'fu': -20.0, 'hup': -19.0, 'ha': -18.0}      # dB, under the cry's LOUD, rising to it beat by beat
BREATHS = [                       # piece, her take (its generation id on the flow), cut (s of the take)
    ('voice-fu-1', 'fzkJXtQWJYobHwXa8lzq', (0.25, 0.48)),
    ('voice-fu-2', 'MgKaasBil9gKUWtXi271', (0.29, 0.52)),
    ('voice-hup-1', 'jvtIXecJ1PH7MA54FxPQ', (0.05, 0.24)),
    ('voice-hup-2', '5dzQSZKELgBqj3JA8aem', (0.88, 1.07)),
    ('voice-ha-1', 'vkn23JsrsY2BcBV6ZLSW', (0.39, 0.62)),
    ('voice-ha-2', 'uc1harPcNVqmwx4HaNYC', (0.17, 0.43)),
]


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


def attack(z):
    """When it first reaches half its loudest (its 10 ms loudness), s from its start."""
    w = int(0.01 * SR)
    e = np.sqrt(np.convolve(z ** 2, np.ones(w) / w, 'same'))
    return int(np.argmax(e >= 0.5 * e.max())) / SR


def write(z, out, name, top):
    """As an mp3 (64 kb/s, mono), its peak under the ceiling once decoded; says what it wrote."""
    for _ in range(3):
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f64le', '-ar', str(SR), '-ac', '1', '-i', '-',
                        '-codec:a', 'libmp3lame', '-b:a', '64k', '-map_metadata', '-1', out],
                       input=z.astype(np.float64).tobytes(), check=True)
        pk = np.max(np.abs(read(out)))
        if pk <= 10 ** (CEILING / 20) * 1.01:
            break
        z *= 10 ** (CEILING / 20) / pk
    back = read(out)
    print(f'  {name:12s} {len(z) / SR:.2f} s  top {top:.3f}  '
          f'{20 * np.log10(max(1e-9, heard_rms(back))):.1f} dB  peak {20 * np.log10(np.max(np.abs(back))):.1f} dB')


def ya():
    y = read(SOURCE)
    z = y[int(CUT[0] * SR):int(CUT[1] * SR)].copy()
    z = signal.sosfiltfilt(signal.butter(2, 45, 'hp', fs=SR, output='sos'), z)
    z *= 10 ** (LOUD / 20) / max(1e-9, heard_rms(z))
    z = limit(z, 10 ** (CEILING / 20))
    fin, fout = int(0.015 * SR), int(0.04 * SR)
    z[:fin] *= np.linspace(0, 1, fin)
    z[-fout:] *= np.linspace(1, 0, fout) ** 1.5
    write(z, OUT, 'voice-ya', BLOW - CUT[0])


def breaths(takes):
    for name, gen, (a, b) in BREATHS:
        y = read(os.path.join(takes, f'{gen}.mp3'))
        z = y[int(a * SR):int(b * SR)].copy()
        z = signal.sosfiltfilt(signal.butter(2, 80, 'hp', fs=SR, output='sos'), z)
        z *= 10 ** (BREATH_LOUD[name.split('-')[1]] / 20) / max(1e-9, heard_rms(z))
        z = limit(z, 10 ** (CEILING / 20))
        fin, fout = int(0.006 * SR), int(0.05 * SR)
        z[:fin] *= np.linspace(0, 1, fin)
        z[-fout:] *= np.linspace(1, 0, fout) ** 1.5
        write(z, os.path.join(GYM, f'{name}.mp3'), name, attack(z))


if __name__ == '__main__':
    if '--takes' in sys.argv:
        breaths(sys.argv[sys.argv.index('--takes') + 1])
    else:
        ya()
