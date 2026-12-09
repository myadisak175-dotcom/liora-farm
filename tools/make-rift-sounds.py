# make-rift-sounds.py  —  the door torn in the air heard: every file rift-sounds.js plays
#
# She chose the door's sounds on 9 Dec 2026 (rift-teleport.js, ?rift=1: "เสียง: อากาศแตกร้าว ฉีกเปิด เสียงฮัมตอนเปิด
# ค้าง เสียงวูบตอนเดินผ่าน"). Made with earshot, as the gym's: what each piece is made of is below (PIECES), laid out with
# make-gym-sounds.py's own layers (its L: the part of a sound, how fast, filtered, faded, laid where its loudest moment
# falls; read its header), levelled and written the same way. Nothing ringing like glass or a shrill glitter (her ice's
# rule: "ไม่มีเสียงวิ้งหรือแก้วแตกแหลมๆ"): by the gym tool's measure of it (of a sound's energy between 2.5 and 10 kHz,
# the share in its strongest 3 % of frequencies), what is used here is 0.17 to 0.30 where it has any such energy at all
# (earshot's glass and glitter, 0.6 to 0.8, are not used: its teleport's sparkle, its magic sparkle, its shine).
#
# Writes assets/audio/rift/<name>.mp3, mono (rift-sounds.js puts each where the door is, left or right, near or far).
# Run from the repository's root, with earshot's python (numpy, scipy, soundfile; ffmpeg with libmp3lame; earshot):
#
#   python tools/make-rift-sounds.py SOURCE_DIR [name ...]      all of them, or only the ones named
#
#   SOURCE_DIR  where earshot's renders are kept between runs (not in the repository), as make-gym-sounds.py keeps them
#               (EARSHOT=/path/to/earshot if it is not on the PATH: github.com/Leonxlnx/earshot, MIT; the name
#               `earshot` on PyPI is another thing)
#
# THE PIECES, and when rift-sounds.js plays each (`top`: s into it that is the moment it is played on):
#   rift-crack   the line of light appears and climbs (0.34 s), and parts 0.4 s after it appears: ice cracking, crisp,
#                a second crack as it climbs, and air drawn in, swelling to the moment it parts
#   rift-split   it parts, the air round it breaks: a deep blow, the rip of something torn wide, the air cracking, a swell
#                of air after
#   rift-hum     while one stands open (a loop, its length LOOP s; the file holds it three times over, so that any LOOP
#                s of its middle loops without a seam: rift-sounds.js loops LOOP s from 1 s in): a low dark drone, a
#                breathy pad over it, and wind through a gap (the air of the two places meeting)
#   rift-take    she walks into it, and it comes over her (0.36 s): a whoosh rushing up to that moment, drawn in, a pop
#   rift-out     she is through: air let go, a soft low thump
#   rift-shut    nobody came, or she walked away: air drawn in, a dull thump as it shuts to a line
import importlib.util
import os
import subprocess
import sys

import numpy as np
from scipy import signal

HERE = os.path.dirname(os.path.abspath(__file__))
_spec = importlib.util.spec_from_file_location('gym_sounds', os.path.join(HERE, 'make-gym-sounds.py'))
gym = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(gym)
L, SR = gym.L, gym.SR

OUT = 'assets/audio/rift'
LOOP = 4.0          # s: the hum's loop

PIECES = {
    'rift-crack': dict(top=0.0, loud=-17, stereo=False, layers=[
        L('ice/crack', frm=0.50, secs=0.70, rate=1.18, hp=260, db=0, peak=0.04, pre=0.02, fout=0.25),
        L('ice/crack@3', frm=0.45, secs=0.60, rate=1.35, hp=400, lp=8000, db=-6, peak=0.22, pre=0.03, fout=0.2),
        L('rise/reverse', frm=0.85, secs=0.64, hp=160, db=-7, peak=0.40, pre=0.38, fin=0.20, fout=0.02),
    ]),
    'rift-split': dict(top=0.02, loud=-13, stereo=False, layers=[
        L('boom/heavy', frm=0.0, secs=1.5, lp=2600, db=-1, peak=0.03, pre=0.01, fout=0.6),
        L('cloth/tear', frm=0.0, secs=0.75, rate=0.78, hp=180, db=-3, peak=0.04, pre=0.01, fout=0.3),
        L('ice/crack@5', frm=0.45, secs=0.65, rate=0.92, hp=300, db=-8, peak=0.03, pre=0.01, fout=0.3),
        L('whoosh/low', frm=0.0, secs=0.97, hp=120, db=-11, peak=0.30, fin=0.12, fout=0.4),
    ]),
    'rift-take': dict(top=0.0, loud=-14, stereo=False, layers=[
        L('rise/reverse', frm=0.95, secs=0.54, hp=140, db=0, peak=0.36, pre=0.35, fin=0.08, fout=0.015),
        L('whoosh/deep', frm=0.20, secs=0.70, rate=1.25, hp=120, db=-5, peak=0.33, fin=0.05, fout=0.15),
        L('teleport/out', frm=0.0, secs=0.60, lp=5000, db=-7, peak=0.36, fout=0.12),
    ]),
    'rift-out': dict(top=0.0, loud=-18, stereo=False, layers=[
        L('whoosh/airy', frm=0.0, secs=0.45, hp=200, db=-2, peak=0.06, pre=0.03, fout=0.25),
        L('thump/soft', frm=0.0, secs=0.09, db=-6, at=0.0, fout=0.04),
    ]),
    'rift-shut': dict(top=0.0, loud=-17, stereo=False, layers=[
        L('suck/in', frm=0.0, secs=0.70, hp=150, db=0, peak=0.24, pre=0.23, fin=0.04, fout=0.05),
        L('thump/door', frm=0.0, secs=0.19, lp=4000, db=-5, peak=0.31, fout=0.06),
    ]),
}
HUM = dict(loud=-24, layers=[
    L('drone/dark', frm=1.0, secs=LOOP + 0.8, lp=1800, db=0, at=0.0, fin=0.01, fout=0.01, even=1.0),
    L('pad/air', frm=0.05, secs=LOOP + 0.8, hp=200, lp=6000, db=-6, at=0.0, fin=0.01, fout=0.01, even=1.0),
    L('wind/window', frm=3.0, secs=LOOP + 0.8, hp=500, lp=5000, db=-13, at=0.0, fin=0.01, fout=0.01, even=1.0),
])


def hum(src_dir, name='rift-hum'):
    """the hum: its layers laid together, its end crossfaded into its beginning (a loop of LOOP s), written three times
    over (any LOOP s of its middle then loops without a seam, wherever the mp3's own delay puts its start)"""
    parts = [gym.layer(src_dir, a) for a in HUM['layers']]
    n = max(len(y) for y, _ in parts)
    mix = np.zeros((n, 2))
    for y, _ in parts:
        mix[:len(y)] += y
    mix = mix.mean(1)
    k, m = int(0.8 * SR), int(LOOP * SR)              # (crossfaded over 0.8 s: its tail laid into its head, equal power)
    f = np.linspace(0, 1, k)
    loop = mix[:m].copy()
    loop[:k] = mix[:k] * np.sin(f * np.pi / 2) + mix[m:m + k] * np.cos(f * np.pi / 2)
    loop = signal.sosfiltfilt(signal.butter(2, 45, 'hp', fs=SR, output='sos'), np.tile(loop, 3))[m:2 * m]
    w = int(SR * 0.1)
    heard = signal.sosfiltfilt(signal.butter(2, [120, 9000], 'bp', fs=SR, output='sos'), loop)
    rms = np.sqrt(np.max(np.convolve(heard ** 2, np.ones(w) / w, 'valid')))
    loop *= 10 ** (HUM['loud'] / 20) / max(1e-9, rms)
    out = np.tile(loop, 3)[:, None]
    mp3 = os.path.join(OUT, name + '.mp3')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-',
                    '-codec:a', 'libmp3lame', '-b:a', gym.MONO_RATE, '-map_metadata', '-1', mp3],
                   input=out.astype(np.float32).tobytes(), check=True)
    print("  %-13s loop %.1f s (x3)   peak %5.1f dB   %d kB" % (name, LOOP, 20 * np.log10(np.max(np.abs(out))), os.path.getsize(mp3) // 1024))


if __name__ == '__main__':
    if len(sys.argv) < 2:
        sys.exit('python tools/make-rift-sounds.py SOURCE_DIR [name ...]      (the header says the rest)')
    src_dir, names = sys.argv[1], sys.argv[2:] or list(PIECES) + ['rift-hum']
    os.makedirs(src_dir, exist_ok=True)
    os.makedirs(OUT, exist_ok=True)
    gym.OUT, gym.PIECES = OUT, PIECES                 # (the gym tool's own make(), for these pieces, into this folder)
    for name in names:
        if name == 'rift-hum':
            hum(src_dir)
        else:
            gym.make(src_dir, name)
