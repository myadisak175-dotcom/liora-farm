#!/usr/bin/env python3
# make-gym-voice.py  —  her voice in the gym: Vivi's shouts and breaths, cut from her ElevenLabs takes
#
# (8 Dec 2026: "ใส่เสียงแนวๆ anime ลง ไป ดี แบบ เสียง ย้ะ ย๊าาาาา แล้วก็ พูด ว่า fire ball ท่า ระเบิดก็ explosion เป็นแนวๆ
# น่ารัก ญี่ปุ่นๆ แต่พูด อังกฤษ". Three voices made for her by ElevenLabs' voice design had no weight ("เสียง ดูไม่มีน้ำหนัก
# เลย อยากได้นักพากย์อาชีพ"); of three professional voices from its library she chose Gigi ("เอา gigi"), and asked for
# breaths as well: "น่าจะมีเสียง ห้ะ ห๊าาาา แบบ สั้นๆ ด้วย ไว้ลงคอมโบ คล้ายเสียงหายใจ". Then: "โหลดมา ใส่เลย".)
#
#   python3 tools/make-gym-voice.py TAKES_DIR                      the pieces, as assets/audio/gym/voice-*.mp3
#   python3 tools/make-gym-voice.py TAKES_DIR --carry OUT.opus     the same pieces one after another in one Opus file,
#                                                                  their places in OUT.opus.json: for where her takes
#                                                                  are but the repository is not
#   python3 tools/make-gym-voice.py --uncarry IN.opus              that file's pieces, as assets/audio/gym/voice-*.mp3
#
# How they came here: no agent can fetch from ElevenLabs. Its own sandbox (creative_execute_sandbox, on her flow) can
# read her takes but reaches nothing else; what it prints is all that comes back. So this tool ran there with --carry,
# and the Opus file (28 kbps) came back printed, in pieces, each checked; --uncarry wrote the MP3s here.
#
# TAKES_DIR: her takes (not kept in the repository), ElevenLabs v4 speech, the voice Gigi (n7Wi4g1bhpw4Bs8HK5ph,
# "Gigi - Cute, Peppy, Energetic"), flow flaD0TZRnGFNkKWnmRqj, two takes of each. Which is which, by the time in its
# name (ElevenLabs names a take by the start of what it was asked to say and the time it was made, UTC); what was
# found in each (measured: no agent hears):
#
#   07:00:24  "[exhales sharply] Hah! [short pause] Ha! [short pause] Haaah! [short pause] Hah!"
#             seven and six sounds: a soft breath first (20 dB under the rest), a long haaah (0.9 s), and five and
#             four short breaths, 0.27 to 0.40 s. voice-hah: the first three short ones of each
#   06:57:56  "[shouting] Ya! [short pause] Hah! [short pause] Yah! [short pause] Hyah!"
#             four shouts, 0.33 to 0.48 s. voice-ya: "Ya!" and "Yah!" (her "ย้ะ")
#   06:57:57  "[shouting] Yaaaaaaaaaah!"      one cry, 1.5 and 1.6 s: voice-yaa
#   06:58:03  "[shouting] Fireball!"          0.86 and 0.94 s: voice-fireball
#   06:57:59  "[shouting] [dramatically] EXPLOSION!"      a breath drawn in, and 0.13 s after it the word (0.95 s):
#             voice-explosion, the two as one
#   06:55:12  the audition she chose the voice by ("Ya! Ya! Yaaaaaaah! Fireball! EXPLOSION!" said in one go): not
#             used, each line has its own take. 06:54:56 and 06:55:06: the same said by the two voices she did not
#             choose (Kaori, Ember): not used
#
# WHAT IS DONE
#   Each take is cut where she is silent (what is 38 dB under its loudest moment, longer than 0.12 s), each part kept
#   with 25 ms before it and 90 ms after. A part is given weight as a phone's speaker will give it: what lies under
#   90 Hz taken out, its body lifted (+2.5 dB about 220 Hz), its presence (+2 dB about 3.2 kHz), its loudest 12 dB
#   gently held together (3:1, 5 ms / 90 ms) and a little warmth (soft saturation) so it stays dense when the fire
#   is loud round it. Then levelled as the gym's pieces are (tools/make-gym-sounds.py): its loudest 0.1 s between
#   120 Hz and 9 kHz brought to its line's `loud` dB, its peaks under CEILING, written mono.
#   `top`, s into it, is its moment (vfx-gym-sounds.js' PIECES, the same numbers): a breath's or a shout's attack
#   (its loudness first at half its most), the blow it goes with; EXPLOSION's end (its last sound 24 dB under its
#   loudest), the blast it ends on. What each part is, how long, its top and its loudness are printed.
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
RATE = '64k'                      # mono, as the gym's other mono pieces
CARRY = '28k'                     # the Opus that carries them (a voice: as good as a 64k mp3)
GAP = 0.1                         # s of silence between two pieces in it (nothing of one bleeds into the next)
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'audio', 'gym')

# each line: how loud (its loudest 0.1 s, as a phone gives it; the fire's shot is -17, its blow -15) and where its moment is
LINES = {
    'hah':       dict(loud=-17.0, top='attack'),      # a breath on a light beat: under the shot's whoosh, not over it
    'ya':        dict(loud=-13.5, top='attack'),
    'yaa':       dict(loud=-13.0, top='attack'),
    'fireball':  dict(loud=-13.0, top='attack'),
    'explosion': dict(loud=-12.0, top='end'),
}
# which take is which: the minute and second it was made (its two takes have the same), and what of it is used:
#   a list: its parts in order, each a line (None: not used)
#   ('one', line): all its parts as one
#   ('breaths', line, most): its short parts (under 0.6 s) no softer than 14 dB under its loudest, the first `most`
TAKES = {
    '0024': ('breaths', 'hah', 3),
    '5756': ['ya', None, 'ya', None],
    '5757': ['yaa'],
    '5803': ['fireball'],
    '5759': ('one', 'explosion'),
}
ORDER = ['hah', 'ya', 'yaa', 'fireball', 'explosion']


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
    """Where she makes a sound: (begin, end, its loudest dB) in samples, cut where she is silent longer than `gap` s."""
    e, hop = envelope(y)
    on = e > e.max() + floor
    runs, i, n = [], 0, len(on)
    while i < n:
        if on[i]:
            j = i
            while j < n and on[j]:
                j += 1
            if runs and (i - runs[-1][1]) * hop < gap:
                runs[-1][1] = j
            else:
                runs.append([i, j])
            i = j
        else:
            i += 1
    out = []
    for a, b in runs:
        if (b - a) * hop < least:
            continue
        s = max(0, int((a * hop - pre) * SR))
        t = min(len(y), int((b * hop + post) * SR))
        if out and s < out[-1][1]:            # (never into the part before)
            s = out[-1][1]
        out.append([s, t, float(e[a:b].max())])
    for k in range(len(out) - 1):             # (nor its tail into the part after)
        out[k][1] = min(out[k][1], out[k + 1][0])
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
    w = min(int(SR * 0.1), len(h))
    return np.sqrt(np.max(np.convolve(h ** 2, np.ones(w) / w, 'valid')))


def weigh(y):
    """Weight, as a phone's speaker will give it: no rumble, its body and its presence lifted, its peaks held together."""
    y = signal.sosfiltfilt(signal.butter(2, 90, 'hp', fs=SR, output='sos'), y)
    for f0, gdb, q in ((220, 2.5, 0.9), (3200, 2.0, 1.0)):
        b, a = peaking(f0, gdb, q)
        y = signal.filtfilt(b, a, y)
    y = y / max(1e-9, np.max(np.abs(y))) * 10 ** (-3 / 20)
    y = compress(y)
    k, pk = 1.8, max(1e-9, np.max(np.abs(y)))      # (warmth: a little of it softly saturated)
    return 0.75 * y + 0.25 * np.tanh(k * y / pk) / np.tanh(k) * pk


def moment(y, how):
    e, hop = envelope(y)
    if how == 'end':
        idx = np.nonzero(e > e.max() - 24)[0]
        return float(idx[-1] * hop) if len(idx) else len(y) / SR
    idx = np.nonzero(e > e.max() - 6)[0]
    return float(idx[0] * hop) if len(idx) else 0.0


def which(path):
    """What of it is used, by the minute and second in its name (each node's own; a phone may change the rest)."""
    m = re.search(r'2026\D?12\D?08\D?(0[67])\D?(\d\d)\D?(\d\d)', os.path.basename(path))
    return TAKES.get(m.group(2) + m.group(3)) if m else None


def pieces(src):
    """Every piece, made: [(name, samples, top, loud, from)]"""
    made, count = [], {}
    for f in sorted(glob.glob(os.path.join(src, '**', '*.mp3'), recursive=True)):
        use = which(f)
        if not use:
            print(f'  not used: {os.path.basename(f)}')
            continue
        y = read(f)
        cuts = parts(y)
        if isinstance(use, list):
            if len(cuts) != len(use):
                print(f'! {os.path.basename(f)}: {len(cuts)} sounds for {len(use)} {use}: left out, look at it')
                continue
            todo = [((s, t), line) for (s, t, _), line in zip(cuts, use) if line]
        elif use[0] == 'one':
            todo = [((cuts[0][0], cuts[-1][1]), use[1])]
        else:
            loudest = max(c[2] for c in cuts)
            short = [(s, t) for s, t, db in cuts if db > loudest - 14 and (t - s) / SR < 0.6]
            todo = [(c, use[1]) for c in short[:use[2]]]
        for (s, t), line in todo:
            z = weigh(y[s:t].copy())
            z *= 10 ** (LINES[line]['loud'] / 20) / max(1e-9, heard_rms(z))
            z = limit(z, 10 ** (CEILING / 20))
            fin, fout = int(0.004 * SR), int(0.05 * SR)
            z[:fin] *= np.linspace(0, 1, fin)
            z[-fout:] *= np.linspace(1, 0, fout) ** 1.5
            made.append([line, z, moment(z, LINES[line]['top']), f'{os.path.basename(f)} @ {s / SR:.2f} s'])
    made.sort(key=lambda m: ORDER.index(m[0]))       # (stable: each line's in the order of its takes)
    out = []
    for line, z, top, frm in made:
        count[line] = count.get(line, 0) + 1
        out.append((f'voice-{line}-{count[line]}', z, top, 20 * np.log10(max(1e-9, heard_rms(z))), frm))
    return out


def write(name, z):
    """As an MP3 at RATE, its peak after decoding under the ceiling."""
    mp3 = os.path.join(OUT, name + '.mp3')
    for _ in range(3):
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f64le', '-ar', str(SR), '-ac', '1', '-i', '-',
                        '-codec:a', 'libmp3lame', '-b:a', RATE, '-map_metadata', '-1', mp3],
                       input=z.astype(np.float64).tobytes(), check=True)
        pk = np.max(np.abs(read(mp3)))
        if pk <= 10 ** (CEILING / 20) * 1.01:
            break
        z = z * 10 ** (CEILING / 20) / pk


def show(name, n, top, loud, frm=''):
    print(f'  {name:20s} {n / SR:5.2f} s  top {top:5.3f}  {loud:6.1f} dB   {frm}')


def main():
    args = sys.argv[1:]
    if not args:
        sys.exit('python3 tools/make-gym-voice.py TAKES_DIR [--carry OUT.opus] | --uncarry IN.opus')
    if args[0] == '--uncarry':
        opus = args[1]
        places = json.load(open(opus + '.json', encoding='utf-8'))
        y = read(opus)
        for p in places:
            z = y[p['at']:p['at'] + p['n']].copy()
            z = limit(z, 10 ** (CEILING / 20))
            write(p['name'], z)
            show(p['name'], p['n'], p['top'], 20 * np.log10(max(1e-9, heard_rms(z))), f"(made: {p['loud']:.1f} dB)")
        return
    made = pieces(args[0])
    if '--carry' in args:
        opus = args[args.index('--carry') + 1]
        gap = np.zeros(int(GAP * SR))
        seq, places, at = [gap], [], len(gap)
        for name, z, top, loud, frm in made:
            seq += [z, gap]
            places.append(dict(name=name, at=at, n=len(z), top=round(top, 3), loud=round(loud, 1)))
            at += len(z) + len(gap)
            show(name, len(z), top, loud, frm)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f64le', '-ar', str(SR), '-ac', '1', '-i', '-',
                        '-codec:a', 'libopus', '-b:a', CARRY, '-vbr', 'constrained', '-application', 'audio',
                        '-map_metadata', '-1', opus],
                       input=np.concatenate(seq).astype(np.float64).tobytes(), check=True)
        json.dump(places, open(opus + '.json', 'w', encoding='utf-8'), separators=(',', ':'))
        return
    for name, z, top, loud, frm in made:
        write(name, z)
        show(name, len(z), top, loud, frm)


if __name__ == '__main__':
    main()
