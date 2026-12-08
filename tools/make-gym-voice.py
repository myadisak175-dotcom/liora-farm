#!/usr/bin/env python3
# make-gym-voice.py  —  her voice in the gym: Vivi's shouts and breaths, cut from her ElevenLabs takes
#
# (8 Dec 2026: "ใส่เสียงแนวๆ anime ลง ไป ดี แบบ เสียง ย้ะ ย๊าาาาา แล้วก็ พูด ว่า fire ball ท่า ระเบิดก็ explosion เป็นแนวๆ
# น่ารัก ญี่ปุ่นๆ แต่พูด อังกฤษ". Three voices made for her by ElevenLabs' voice design had no weight ("เสียง ดูไม่มีน้ำหนัก
# เลย อยากได้นักพากย์อาชีพ"); of three professional voices from its library she chose Gigi ("เอา gigi"), and asked for
# breaths as well: "น่าจะมีเสียง ห้ะ ห๊าาาา แบบ สั้นๆ ด้วย ไว้ลงคอมโบ คล้ายเสียงหายใจ".)
#
#   python3 tools/make-gym-voice.py TAKES_DIR [--dry]
#
# TAKES_DIR: her takes as she downloaded them (not kept in the repository), ElevenLabs v4 speech, the voice Gigi
# (n7Wi4g1bhpw4Bs8HK5ph, "Gigi - Cute, Peppy, Energetic"), flow flaD0TZRnGFNkKWnmRqj. Which is which, by its name
# (ElevenLabs names a take by the start of what it was asked to say and the time it was made, UTC):
#
#   ...[exhales sharpl_..T07:00:24   "[exhales sharply] Hah! [short pause] Ha! [short pause] Haaah! [short pause] Hah!"
#                                     four breaths: voice-hah
#   ...[shouting] Ya! _..T06:57:56   "[shouting] Ya! [short pause] Hah! [short pause] Yah! [short pause] Hyah!"
#                                     four shouts: voice-ya
#   ...[shouting] Yaaa_..T06:57:57   "[shouting] Yaaaaaaaaaah!"      the long cry: voice-yaa
#   ...[shouting] Fire_..T06:58:03   "[shouting] Fireball!"          voice-fireball
#   ...[shouting] [dra_..T06:57:59   "[shouting] [dramatically] EXPLOSION!"      voice-explosion
#   ...[shouting] Ya! _..T06:55:12   the audition she chose the voice by: "[shouting] Ya! [short pause] Ya! [short pause]
#                                     Yaaaaaaah! [pause] Fireball! [pause] [dramatically] EXPLOSION!": its five, to
#                                     the lines above (ya, ya, yaa, fireball, explosion)
#   ...[shouting] Ya! _..T06:54:56 and ..T06:55:06: the same audition by the two voices she did not choose (Kaori,
#                                     Ember): not used
#
# WHAT IS DONE
#   Each take is cut where she is silent (what is 38 dB under its loudest moment, longer than 0.12 s), each part kept
#   with 25 ms before it and 90 ms after. A part is given weight as a phone's speaker will give it: what lies under
#   90 Hz taken out, its body lifted (+2.5 dB about 220 Hz), its presence (+2 dB about 3.2 kHz), its loudest 12 dB
#   gently held together (3:1, 5 ms / 90 ms) and a little warmth (soft saturation) so it stays dense when the fire
#   is loud round it. Then levelled as the gym's pieces are (tools/make-gym-sounds.py): its
#   loudest 0.1 s between 120 Hz and 9 kHz brought to its line's `loud` dB, its peaks under CEILING, written mono.
#   `top`, s into it, is its moment (vfx-gym-sounds.js' PIECES, the same numbers): a breath's or a shout's attack
#   (its loudness first at half its most), the blow it goes with; EXPLOSION's end (its last sound 24 dB under its
#   loudest), the blast it ends on.
#   Measured, not heard: no agent hears. What each part is, how long, its top and its loudness are printed.
import glob
import json
import os
import re
import subprocess
import sys

import numpy as np
from scipy import ndimage, signal

SR = 48000
CEILING = -1.5                    # dB: no file's peak over this (an mp3 decoder overshoots a little)
RATE = '96k'                      # mono: a voice's breath and its s want more than an effect's 64k
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'audio', 'gym')

# each line: how loud (its loudest 0.1 s, as a phone gives it; the fire's shot is -17, its blow -15) and where its moment is
LINES = {
    'hah':       dict(loud=-17.0, top='attack'),      # a breath on a light beat: under the shot's whoosh, not over it
    'ya':        dict(loud=-13.5, top='attack'),
    'yaa':       dict(loud=-13.0, top='attack'),
    'fireball':  dict(loud=-13.0, top='attack'),
    'explosion': dict(loud=-12.0, top='end'),
}
# which take is which: the start of its name, and the minute and second it was made (its two takes have the same)
TAKES = [
    ('[exhales sharpl', '0024', ['hah', 'hah', 'hah', 'hah']),
    ('[shouting] Ya!', '5756', ['ya', 'ya', 'ya', 'ya']),
    ('[shouting] Yaaa', '5757', ['yaa']),
    ('[shouting] Fire', '5803', ['fireball']),
    ('[shouting] [dra', '5759', ['explosion']),
    ('[shouting] Ya!', '5512', ['ya', 'ya', 'yaa', 'fireball', 'explosion']),
]


def read(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(np.float64)


def envelope(y, hop=0.005, win=0.02):
    """Its loudness every 5 ms (an RMS over 20 ms), in dB."""
    h, w = int(hop * SR), int(win * SR)
    p = np.convolve(y ** 2, np.ones(w) / w, 'same')[::h]
    return 10 * np.log10(np.maximum(p, 1e-12)), hop


def parts(y, floor=-38.0, gap=0.12, least=0.06, pre=0.025, post=0.09):
    """Where she makes a sound: (begin, end) in samples, cut where she is silent longer than `gap` s."""
    e, hop = envelope(y)
    on = e > e.max() + floor
    runs, i, n = [], 0, len(on)
    while i < n:
        if on[i]:
            j = i
            while j < n and on[j]:
                j += 1
            runs.append([i, j])
            i = j
        else:
            i += 1
    merged = []
    for r in runs:
        if merged and (r[0] - merged[-1][1]) * hop < gap:
            merged[-1][1] = r[1]
        else:
            merged.append(r)
    out = []
    for k, (a, b) in enumerate(merged):
        if (b - a) * hop < least:
            continue
        s = max(0, int((a * hop - pre) * SR))
        t = min(len(y), int((b * hop + post) * SR))
        if out and s < out[-1][1]:            # (never into the part before)
            s = out[-1][1]
        out.append((s, t))
    if out:                                   # (the part after begins where this one's tail may run to)
        for k in range(len(out) - 1):
            out[k] = (out[k][0], min(out[k][1], out[k + 1][0]))
    return out


def peaking(f0, gain_db, q):
    a = 10 ** (gain_db / 40)
    w = 2 * np.pi * f0 / SR
    al = np.sin(w) / (2 * q)
    b = np.array([1 + al * a, -2 * np.cos(w), 1 - al * a])
    d = np.array([1 + al / a, -2 * np.cos(w), 1 - al / a])
    return b / d[0], d / d[0]


def compress(y, under=12.0, ratio=3.0, attack=0.005, release=0.09, knee=6.0):
    """Its peaks held together, gently: what is less than `under` dB beneath its loudest brought down by `ratio`
    (its loudness taken over 10 ms, so that a low note's own wave is not bent)."""
    w = int(0.010 * SR)
    lvl = 10 * np.log10(np.maximum(np.convolve(y ** 2, np.ones(w) / w, 'same'), 1e-12))
    over = lvl - (lvl.max() - under)
    g = np.where(over <= -knee / 2, 0.0,
                 np.where(over >= knee / 2, -(1 - 1 / ratio) * over,
                          -(1 - 1 / ratio) * (over + knee / 2) ** 2 / (2 * knee)))
    aa, ar = np.exp(-1 / (attack * SR)), np.exp(-1 / (release * SR))
    out, cur = np.empty_like(g), 0.0
    for i, v in enumerate(g):                 # (a gain that falls fast and comes back slowly)
        cur = aa * cur + (1 - aa) * v if v < cur else ar * cur + (1 - ar) * v
        out[i] = cur
    return y * 10 ** (out / 20)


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


def heard_rms(y):
    """Its loudest 0.1 s as a phone gives it (120 Hz to 9 kHz), as a level."""
    h = signal.sosfiltfilt(signal.butter(2, [120, 9000], 'bp', fs=SR, output='sos'), y)
    w = int(SR * 0.1)
    return np.sqrt(np.max(np.convolve(h ** 2, np.ones(min(w, len(h))) / min(w, len(h)), 'valid')))


def weigh(y):
    """Weight, as a phone's speaker will give it: no rumble, its body and its presence lifted, its peaks held together."""
    y = signal.sosfiltfilt(signal.butter(2, 90, 'hp', fs=SR, output='sos'), y)
    for f0, gdb, q in ((220, 2.5, 0.9), (3200, 2.0, 1.0)):
        b, a = peaking(f0, gdb, q)
        y = signal.filtfilt(b, a, y)
    y = y / max(1e-9, np.max(np.abs(y))) * 10 ** (-3 / 20)
    y = compress(y)
    k = 1.8                                   # (warmth: a little of it softly saturated)
    y = 0.75 * y + 0.25 * np.tanh(k * y / max(1e-9, np.max(np.abs(y)))) / np.tanh(k) * np.max(np.abs(y))
    return y


def moment(y, how):
    e, hop = envelope(y)
    if how == 'end':
        idx = np.nonzero(e > e.max() - 24)[0]
        return float(idx[-1] * hop) if len(idx) else len(y) / SR
    idx = np.nonzero(e > e.max() - 6)[0]
    return float(idx[0] * hop) if len(idx) else 0.0


def which(path):
    """Its lines, by the minute and second in its name (each node's own; a phone may have changed the rest of it)."""
    base = os.path.basename(path)
    m = re.search(r'2026\D?12\D?08\D?(0[67])\D?(\d\d)\D?(\d\d)', base)
    if not m:
        return None, None
    for head, ms, lines in TAKES:
        if m.group(2) + m.group(3) == ms:
            return head, lines
    return None, None


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__ or 'python3 tools/make-gym-voice.py TAKES_DIR')
    src, dry = sys.argv[1], '--dry' in sys.argv
    files = sorted(glob.glob(os.path.join(src, '**', '*.mp3'), recursive=True))
    made, count = {}, {}
    for f in files:
        head, lines = which(f)
        if not lines:
            print(f'  not hers (or not used): {os.path.basename(f)}')
            continue
        y = read(f)
        cuts = parts(y)
        if len(cuts) != len(lines):
            print(f'! {os.path.basename(f)}: {len(cuts)} parts for {len(lines)} lines {lines}: left out, look at it')
            continue
        for (s, t), line in zip(cuts, lines):
            z = weigh(y[s:t].copy())
            z *= 10 ** (LINES[line]['loud'] / 20) / max(1e-9, heard_rms(z))
            z = limit(z, 10 ** (CEILING / 20))
            fin, fout = int(0.004 * SR), int(0.05 * SR)
            z[:fin] *= np.linspace(0, 1, fin)
            z[-fout:] *= np.linspace(1, 0, fout) ** 1.5
            count[line] = count.get(line, 0) + 1
            name = f'voice-{line}-{count[line]}'
            top = moment(z, LINES[line]['top'])
            mp3 = os.path.join(OUT, name + '.mp3')
            if not dry:
                for _ in range(3):
                    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f64le', '-ar', str(SR), '-ac', '1', '-i', '-',
                                    '-codec:a', 'libmp3lame', '-b:a', RATE, '-map_metadata', '-1', mp3],
                                   input=z.astype(np.float64).tobytes(), check=True)
                    back = read(mp3)
                    pk = np.max(np.abs(back))
                    if pk <= 10 ** (CEILING / 20) * 1.01:
                        break
                    z *= 10 ** (CEILING / 20) / pk
            made[name] = dict(top=round(top, 3), secs=round(len(z) / SR, 3),
                              loud=round(20 * np.log10(max(1e-9, heard_rms(z))), 1),
                              src=os.path.basename(f), at=round(s / SR, 3))
            print(f'  {name:20s} {len(z) / SR:5.2f} s  top {top:5.3f}  {made[name]["loud"]:6.1f} dB   '
                  f'<- {os.path.basename(f)} @ {s / SR:.2f} s')
    print(json.dumps({k: dict(top=v['top']) for k, v in made.items()}, indent=1))
    for line in LINES:
        print(f"  '{'voice-' + line}': {count.get(line, 0)},")


if __name__ == '__main__':
    main()
