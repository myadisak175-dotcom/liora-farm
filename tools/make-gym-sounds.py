# make-gym-sounds.py  —  the gym's skills heard: every file vfx-gym-sounds.js plays, made with earshot
#
# ("มา ทำเสียง ให้ สกิล เรา กัน ค่ะ ใช้ของ ที่เรามี howler.js earshot อะไรก็แล้วแต่ใส่มา ให้หมดเลยค่ะ ถ้าไม่พอ เอา
# eleven lab", 5 Dec 2026.) Writes assets/audio/gym/<name>.mp3. Run from the repository's root, with earshot's python
# (it needs numpy, scipy and soundfile, which earshot has; ffmpeg with libmp3lame; and earshot itself to render):
#
#   python tools/make-gym-sounds.py SOURCE_DIR [name ...]        all of them, or only the ones named
#
#   SOURCE_DIR  where earshot's renders are kept between runs (not in the repository): each sound in SOURCES is made
#               there once, as    earshot make --sound <id> --seed 7 -o SOURCE_DIR/<id with _ for />.wav
#               (earshot: github.com/Leonxlnx/earshot, MIT, the tool the user sent; EARSHOT=/path/to/earshot if it is
#               not on the PATH). Its sounds are computed, the real ones from models learned from public-domain
#               recordings: nothing recorded is shipped, and what it makes is ours to use.
#
# WHAT IS DONE
#   A piece is layers of those renders. Each layer (L, below): a part of a render (frm, secs), played slower or
#   faster (rate: lower and longer together), less what lies under hp and over lp (Hz), faded in and out (fin, fout),
#   at its gain (db), laid either where it begins (at, s) or so that its own loudest moment falls at `peak` s: that
#   is how a whoosh is made to crest, and a blow to land, exactly at the piece's moment. pre: no more than so many
#   seconds of it kept before that loudest moment (a blow is heard when it is seen: it cannot begin before).
#   The piece is then levelled and written as an MP3, mono (stereo: the long wide ones). Levelled by what a phone's
#   speaker gives of it: its loudest 0.1 s between 120 Hz and 9 kHz is brought to `loud` dB (a boom that is mostly
#   under 100 Hz is heard on a phone by what it has above; nothing is kept under 45 Hz), and its peaks are then held
#   under CEILING by a limiter (limit(), below).
#   `top` is the piece's moment, s into it: the shot leaves her hand, the blow lands. vfx-gym-sounds.js begins each
#   piece so that its top is heard when the thing is seen (its PIECES has the same numbers: change both, and raise
#   its MADE so phones fetch the files again).
#   The phoenix's cry is no bird earshot has: a macaw's scream slowed to a great bird's, an elephant's trumpet under
#   it, and a falling screech made here (screech(), below) for its shape.

import sys, os, subprocess, shutil
import numpy as np
import soundfile as sf
from scipy import signal, ndimage

SR = 48000
CEILING = -1.5            # dB: no file's peak over this (an mp3 decoder overshoots a little)
MONO_RATE, STEREO_RATE = '64k', '96k'
SEED = 7
OUT = 'assets/audio/gym'


def L(src, db=0.0, at=None, peak=None, frm=0.0, secs=None, rate=1.0, hp=None, lp=None, fin=0.005, fout=0.04, rev=False, pre=None):
    return dict(src=src, db=db, at=at, peak=peak, frm=frm, secs=secs, rate=rate, hp=hp, lp=lp, fin=fin, fout=fout, rev=rev, pre=pre)


# name: top (s), loud (dB), stereo, its layers (hp: nothing kept under so many Hz, 45 if not said; cut: silent from there)
PIECES = {
    # ---------------------------------------------------------------- fire
    # a quick shot (and each of a volley's five): it catches, and leaves with a short heavy whoosh
    'fire-shot': dict(top=0.22, loud=-17, stereo=False, layers=[
        L('match/strike', -8, at=0.00, frm=0.05, secs=0.36, hp=300, lp=9000, fout=0.12),
        L('whoosh_fast/heavy', -4, peak=0.22, hp=120, lp=6500),
        L('fire/whoosh', -5, peak=0.26, frm=0.50, secs=0.75, rate=1.35, hp=150, fin=0.06, fout=0.30),
        L('boom/deep', -9, peak=0.22, rate=1.2, lp=420),
    ]),
    # it lands: a small burst, a flare of flame, crackle
    'fire-hit': dict(top=0.03, loud=-15, stereo=False, layers=[
        L('explosion/small', -3, peak=0.03, rate=0.9, hp=70, lp=7500, pre=0.03),
        L('fire/whoosh', -8, at=0.03, frm=0.60, secs=0.80, rate=1.2, hp=150, fin=0.02, fout=0.45),
        L('fire/camp', -11, at=0.05, frm=5.50, secs=0.70, hp=1500, fin=0.02, fout=0.35),
    ]),
    # the charged shot: a roar gathering for 0.96 s, then it goes
    'fire-meteor': dict(top=0.96, loud=-15, stereo=True, layers=[
        L('riser/swell', -9, at=0.00, frm=1.19, secs=0.98, hp=150, lp=8000, fin=0.35, fout=0.03),
        L('fire/large', -9, at=0.00, frm=10.0, secs=1.00, rate=0.9, hp=100, lp=5000, fin=0.60, fout=0.18),
        L('sub/swell', -9, at=0.02, frm=0.90, secs=0.94, lp=200, fin=0.40, fout=0.08),
        L('whoosh_big/jet', -3, peak=0.96, rate=1.1, hp=80, lp=7000),
        L('fire/whoosh', -4, peak=0.98, frm=0.40, secs=1.70, rate=0.85, hp=90, fin=0.10, fout=0.70),
        L('boom/heavy', -7, peak=0.96, secs=1.3, lp=320, fout=0.7),
    ]),
    # it lands: the big burst
    'fire-blast': dict(top=0.04, loud=-12.5, stereo=True, layers=[
        L('explosion/big', -2, peak=0.04, rate=0.92, hp=40, pre=0.04),
        L('impact/punch', -6, peak=0.04, lp=260, secs=1.8, fout=0.9, pre=0.04),
        L('fire/whoosh', -7, at=0.04, frm=0.70, secs=1.55, rate=0.8, hp=90, fin=0.03, fout=1.0),      # (from its crest: one burst, not two)
        L('break/rock', -10, at=0.09, rate=0.8, hp=200),
        L('fire/camp', -13, at=0.30, frm=5.30, secs=1.70, hp=1200, fin=0.10, fout=0.9),
    ]),
    # ---------------------------------------------------------------- ice
    # a quick bolt: frost creaks as it forms, then a thin cold cut of air and a glass note
    'ice-shot': dict(top=0.20, loud=-18, stereo=False, layers=[
        L('ice/crack', -9, at=0.00, frm=0.45, secs=0.30, rate=1.5, hp=1500, fout=0.06),
        L('whoosh/blade', -5, peak=0.20, rate=0.9, hp=400, lp=12000),
        L('whoosh_fast/crisp', -9, peak=0.21, hp=1200),
        L('note/glass_pluck', -10, at=0.20, secs=0.55, rate=1.5, hp=800, fout=0.40),
        L('sparkle/burst', -13, peak=0.22, hp=3000, fout=0.30),
    ]),
    # it lands: ice breaks
    'ice-hit': dict(top=0.03, loud=-15, stereo=False, layers=[
        L('glass/break', -4, peak=0.03, rate=1.1, hp=300, pre=0.03),
        L('ice/crack', -7, at=0.00, frm=0.55, secs=0.45, rate=1.2, hp=400, fout=0.2),
        L('boom/deep', -10, peak=0.03, lp=300, pre=0.03),
        L('sparkle/burst', -14, at=0.05, hp=3500, fout=0.4),
    ]),
    # the charged bolt: glass singing and frost growing for 0.90 s, then a wide cold rush
    'ice-grand': dict(top=0.90, loud=-15.5, stereo=True, layers=[
        L('pad/glass', -9, at=0.00, frm=0.10, secs=0.92, hp=300, fin=0.50, fout=0.06),
        L('riser/air', -10, at=0.00, frm=1.50, secs=0.90, hp=800, fin=0.40, fout=0.02),
        L('ice/crack', -9, at=0.02, frm=0.00, secs=0.75, rate=0.85, hp=900, fin=0.30, fout=0.05),
        L('shine/sweep', -12, at=0.05, secs=0.90, hp=1500, fin=0.2, fout=0.1),
        L('whoosh_big/swell', -4, peak=0.90, hp=200, lp=9000),
        L('whoosh/blade', -6, peak=0.91, rate=0.7, hp=300),
        L('note/wine_glass', -10, at=0.90, secs=1.3, hp=500, fout=0.9),
        L('boom/deep', -9, peak=0.90, lp=260),
    ]),
    # it lands: a great pane goes, and rings away
    'ice-shatter': dict(top=0.04, loud=-14, stereo=True, layers=[
        L('break/glass', -3, peak=0.04, rate=0.85, hp=150, pre=0.04),
        L('glass/break', -5, peak=0.05, rate=0.8, hp=200, pre=0.05),
        L('bulb/burst', -8, peak=0.04, rate=0.9, pre=0.04),
        L('ice/crack', -5, peak=0.05, rate=0.75, hp=200, pre=0.05),
        L('impact/punch', -7, peak=0.04, lp=220, secs=1.5, fout=1.0, pre=0.04),
        L('note/wind_chime', -14, at=0.10, secs=1.8, hp=2000, fout=1.3),
        L('sparkle/magic', -15, at=0.20, frm=2.30, secs=1.3, hp=2500, fin=0.1, fout=0.9),
    ]),
    # ---------------------------------------------------------------- water
    # a quick ball: it gathers with a bubble, and leaves soft and wet
    'water-shot': dict(top=0.20, loud=-18, stereo=False, layers=[
        L('bubble/rise', -9, at=0.00, frm=0.10, secs=0.30, rate=1.2, fout=0.08),
        L('whoosh/soft', -6, peak=0.20, hp=200, pre=0.20),
        L('whoosh_fast/crisp', -10, peak=0.21, hp=300, lp=3200),
        L('drip/bloop', -8, peak=0.18, rate=0.7),
        L('splash/small', -7, at=0.19, rate=1.15, hp=300, fout=0.2),
    ]),
    # it lands: a splash
    'water-hit': dict(top=0.03, loud=-15, stereo=False, layers=[
        L('splash/plunge', -4, peak=0.03, pre=0.03),
        L('splash/small', -6, peak=0.03, rate=0.8, pre=0.03),
        L('water/plop', -9, peak=0.04, lp=500, pre=0.04),
    ]),
    # the charged one: the ground's water boils up for 0.88 s, then goes
    'water-geyser': dict(top=0.88, loud=-15.5, stereo=True, layers=[
        L('pot/boil', -8, at=0.00, frm=0.60, secs=0.90, hp=150, fin=0.40, fout=0.06),
        L('underwater/deep', -10, at=0.00, frm=4.00, secs=0.90, lp=800, fin=0.40, fout=0.08),
        L('straw/bubbles', -10, at=0.08, frm=0.10, secs=0.90, rate=1.15, fin=0.2, fout=0.06),
        L('rise/air', -11, at=0.00, frm=1.60, secs=0.88, hp=500, lp=6000, fin=0.40, fout=0.02),
        L('whoosh_big/swell', -5, peak=0.88, lp=5000),
        L('whoosh/deep', -8, peak=0.88, lp=1500),
        L('splash/big', -5, peak=0.89, rate=0.9),
    ]),
    # it lands: the water bursts up and rains back down
    'water-burst': dict(top=0.04, loud=-13.5, stereo=True, layers=[
        L('splash/big', -3, peak=0.04, rate=0.75, pre=0.04),
        L('splash/plunge', -6, peak=0.04, rate=0.7, pre=0.04),
        L('waves/rocks', -6, at=0.05, frm=0.50, secs=1.80, hp=150, fin=0.05, fout=1.0),
        L('impact/punch', -8, peak=0.04, lp=200, secs=1.2, fout=0.8, pre=0.04),
        L('swell/air', -12, at=0.02, secs=1.5, hp=2500, fout=1.0),
        L('rain/water', -13, at=0.50, frm=4.80, secs=1.80, hp=1500, fin=0.25, fout=1.0),
    ]),
    # ---------------------------------------------------------------- ☀️ ตะวันถล่ม (vfx-sunfall.js: its beats)
    # from her cast to the lances going up (top: the launch, 1.50 s) and the pillar after them (2.12 s)
    'ult-open': dict(top=1.50, loud=-13, stereo=True, layers=[
        L('magic/cast', -7, at=0.00, secs=1.2, rate=0.7, lp=5000, fout=0.5),                 # the circle is drawn
        L('swell/gong', -10, at=0.00, secs=1.6, rate=0.9, lp=1200, fout=0.8),
        L('fire/whoosh', -7, peak=0.30, frm=0.45, secs=1.15, hp=120, fout=0.6),              # its rim catches (0.30)
        L('fire/large', -11, at=0.25, frm=9.50, secs=1.40, hp=120, fin=0.30, fout=0.20),
        L('riser/tension', -7, at=0.20, frm=1.50, secs=1.30, hp=100, fin=0.50, fout=0.02),   # ... up to the launch
        L('sub/swell', -9, at=0.26, frm=0.60, secs=1.24, lp=180, fin=0.40, fout=0.06),
        L('rocket/launch', -4, peak=1.52, secs=2.3, hp=60, lp=6000, fout=1.3),               # the lances go up
        L('whoosh_big/jet', -5, peak=1.50, rate=1.2, hp=100),
        L('pass/flyby', -7, peak=1.74, rate=1.6, hp=500),                                    # ... and are heard climbing (a phone gives little of the rocket's low roar)
        L('rise/air', -8, at=1.50, frm=1.86, secs=0.62, hp=400, lp=9000, fin=0.12, fout=0.03),
        L('boom/wide', -4, peak=2.12, secs=1.7, hp=80, lp=4000, fout=1.1),                   # the pillar stands
    ]),
    # a star opens in the sky (top), and a ring of fire tears across it
    'ult-sky': dict(top=0.08, loud=-12, stereo=True, layers=[
        L('thunder/crack', -6, peak=0.08, secs=2.6, rate=1.15, hp=150, lp=9000, fout=1.3, pre=0.08),
        L('whoosh/long', -6, at=0.14, hp=100, fout=0.5),
        L('fire/large', -12, at=0.14, frm=3.00, secs=2.00, lp=4000, fin=0.30, fout=0.8),
        L('thunder/roll', -9, at=0.30, frm=0.60, secs=2.60, lp=600, fin=0.30, fout=1.2),
    ]),
    # the sun hangs and burns (a bed: vfx-gym-sounds.js lets it die as the sun draws together)
    'ult-sun': dict(top=0.0, loud=-17, stereo=True, layers=[
        L('drone/dark', -8, at=0.00, frm=2.00, secs=2.80, hp=100, lp=1500, fin=0.60, fout=0.5),      # (hp: what only headphones give of it would be far louder there than on a phone)
        L('fire/large', -8, at=0.00, frm=0.50, secs=2.80, hp=120, lp=3500, fin=0.70, fout=0.5),
        L('rumble/quake', -15, at=0.30, secs=2.00, hp=60, lp=250, fin=0.50, fout=0.5),
    ]),
    # one of the twelve meteors coming down (top: it lands; its burst is fire-hit)
    'ult-streak': dict(top=0.48, loud=-17, stereo=False, layers=[
        L('whoosh/pass', -5, peak=0.44, frm=0.10, secs=0.70, rate=1.3, hp=300, fout=0.08),
        L('dash/air', -8, peak=0.46, rate=0.8, hp=200),
    ]),
    # the sun draws together and falls (top: it lands, where this piece is already silent)
    'ult-fall': dict(top=0.80, loud=-13, stereo=True, layers=[
        L('impact/suck', -6, at=0.05, secs=0.42, rate=0.85, fout=0.04),
        L('riser/shepard', -9, at=0.00, frm=2.91, secs=0.80, hp=300, fin=0.25, fout=0.015),
        L('downlifter/sub_sink', -6, at=0.50, secs=0.30, fin=0.02, fout=0.02),
        L('dash/air', -5, at=0.50, rate=0.7, secs=0.42, fout=0.03),
    ], cut=0.80),
    # it lands: the crack, the boom, and the long roll under the mushroom cloud as it climbs
    # (most of a great explosion is under 200 Hz, where a phone's speaker gives nothing: here the crack, the close
    # burst and the fireball's roar are what a phone plays of it, and what is only for headphones is kept low, since
    # it would use up the room the rest needs)
    'ult-nuke': dict(top=0.05, loud=-8.5, stereo=True, hp=70, layers=[
        L('thunder/crack', -1, peak=0.05, secs=1.6, hp=250, fout=0.8, pre=0.05),
        L('explosion/huge', -1, peak=0.05, hp=100, pre=0.05),
        L('explosion/big', -2, peak=0.06, hp=150, pre=0.05),
        L('explosion/near', -3, peak=0.05, hp=250, pre=0.05),
        L('fire/whoosh', -3, at=0.05, frm=0.70, secs=1.55, rate=0.7, hp=120, fin=0.02, fout=1.2),
        L('impact/blast', -8, peak=0.05, hp=80, lp=500, pre=0.05),
        L('boom/wide', -7, peak=0.05, rate=0.8, lp=2500, pre=0.05),
        L('break/rock', -12, at=0.25, rate=0.7, hp=150),
        L('explosion/far', 0, at=0.60, rate=0.6, hp=70, fin=0.30, fout=2.0),
        L('rumble/quake', -9, at=0.30, lp=150, fin=0.20, fout=0.5),
        L('rumble/quake', -10, at=1.90, lp=150, fin=0.40, fout=0.6),
        L('rumble/quake', -12, at=3.50, lp=150, fin=0.40, fout=1.2),
        # (the roll under the climbing cloud is loud where a phone can give it, 200 Hz to 3 kHz: a boom and then
        # nothing is no mushroom cloud)
        L('thunder/roll', -5, at=1.00, frm=0.80, secs=5.7, rate=0.8, lp=900, fin=0.50, fout=3.0),
        L('fire/large', -4, at=0.30, secs=5.0, rate=0.75, lp=3500, fin=0.50, fout=3.2),
        L('rocket/launch', -5, at=0.40, frm=0.30, secs=4.7, rate=0.7, hp=90, lp=2000, fin=0.40, fout=3.5),
    ]),
    # the phoenix comes up through the cloud (top: its cry, as its wings break out)
    'ult-phoenix': dict(top=0.70, loud=-12.5, stereo=True, layers=[
        L('fire/whoosh', -5, peak=0.66, rate=0.9, hp=90, fout=0.8),
        L('sub/swell', -10, at=0.00, frm=0.90, secs=0.94, lp=200, fin=0.3, fout=0.1),
        L('parrot/squawk', -5, peak=0.70, frm=0.50, secs=1.40, rate=0.72, hp=500, lp=8000, fin=0.03, fout=0.35),
        L('parrot/squawk', -9, peak=0.72, frm=0.50, secs=1.40, rate=0.54, hp=300, lp=5000, fin=0.03, fout=0.5),
        L('parrot/squawk', -13, peak=0.86, frm=0.50, secs=1.40, rate=0.72, hp=700, lp=3500, fin=0.05, fout=0.6),   # its echo off the sky
        L('elephant/trumpet', -10, peak=0.70, rate=1.25, hp=400, lp=6000, fout=0.4),
        L('synth:screech', -9, peak=0.72),
        L('whoosh_big/cape', -7, peak=0.98, rate=0.8, lp=4000),                                # three slow beats of great wings
        L('whoosh_big/cape', -9, peak=1.70, rate=0.75, lp=3500),
        L('whoosh_big/cape', -12, peak=2.45, rate=0.7, lp=3000),
        L('sparkle/magic', -15, at=0.60, frm=2.00, secs=2.5, hp=2500, fin=0.30, fout=1.5),
        L('fire/camp', -18, at=0.80, frm=5.00, secs=2.5, hp=1000, fin=0.2, fout=1.5),
    ]),
    # it burns away
    'ult-fade': dict(top=0.0, loud=-19, stereo=True, layers=[
        L('swell/air', -8, at=0.00, rate=0.8, hp=600, fin=0.05, fout=2.5),
        L('heal/glow', -12, at=0.10, rate=0.6, fout=2.0),
        L('fire/camp', -13, at=0.00, frm=8.00, secs=3.2, hp=1500, fin=0.2, fout=2.5),
    ]),
}


def screech():
    """A great bird's falling cry, made: a rough bright tone sliding down, as a hawk's does."""
    n = int(SR * 1.15)
    t = np.arange(n) / SR
    f = 2900 * np.exp(-t * 0.42) * (1 + 0.012 * np.sin(2 * np.pi * 31 * t)) + 320 * np.exp(-((t - 0.12) / 0.08) ** 2)
    ph = 2 * np.pi * np.cumsum(f) / SR
    rng = np.random.default_rng(SEED)
    rough = signal.sosfilt(signal.butter(2, 90, 'lp', fs=SR, output='sos'), rng.standard_normal(n)) * 9.0
    y = sum(np.sin(k * (ph + rough)) / k ** 1.15 for k in (1, 2, 3, 4, 5))
    env = np.minimum(1, t / 0.07) * np.exp(-np.maximum(0, t - 0.25) * 2.6)
    y = y * env * (1 + 0.25 * np.sin(2 * np.pi * 47 * t))
    y = signal.sosfilt(signal.butter(2, [900, 7000], 'bp', fs=SR, output='sos'), y)
    return np.stack([y, y], 1) / np.max(np.abs(y))


def source(src_dir, sid):
    if sid == 'synth:screech':
        return screech()
    wav = os.path.join(src_dir, sid.replace('/', '_') + '.wav')
    if not os.path.exists(wav):
        earshot = os.environ.get('EARSHOT') or shutil.which('earshot')
        if not earshot:
            sys.exit('earshot is not on the PATH (EARSHOT=/path/to/earshot): cannot make ' + sid)
        subprocess.run([earshot, 'make', '--sound', sid, '--seed', str(SEED), '-o', wav], check=True, capture_output=True)
    y, sr = sf.read(wav, dtype='float64', always_2d=True)
    assert sr == SR, (wav, sr)
    return y if y.shape[1] == 2 else np.repeat(y, 2, 1)


def env_peak(y):
    """s into y of its loudest 10 ms"""
    w = int(SR * 0.01)
    p = np.convolve((y ** 2).sum(1), np.ones(w) / w, 'same')
    return int(np.argmax(p)) / SR


def layer(src_dir, a):
    y = source(src_dir, a['src'])
    i0 = int(a['frm'] * SR)
    i1 = len(y) if a['secs'] is None else min(len(y), i0 + int(a['secs'] * SR))
    y = y[i0:i1]
    if a['rev']:
        y = y[::-1]
    if a['rate'] != 1.0:                                    # slower or faster: lower and longer together
        n = int(len(y) / a['rate'])
        x = np.arange(n) * a['rate']
        y = np.stack([np.interp(x, np.arange(len(y)), y[:, c]) for c in range(2)], 1)
    if a['hp']:
        y = signal.sosfiltfilt(signal.butter(2, a['hp'], 'hp', fs=SR, output='sos'), y, axis=0)
    if a['lp']:
        y = signal.sosfiltfilt(signal.butter(2, a['lp'], 'lp', fs=SR, output='sos'), y, axis=0)
    y = y / max(1e-9, np.max(np.abs(y)))                    # (each layer from its own peak: db is then its level)
    if a['pre'] is not None:
        y = y[max(0, int((env_peak(y) - a['pre']) * SR)):]
    nin, nout = min(len(y), int(a['fin'] * SR)), min(len(y), int(a['fout'] * SR))
    if nin > 1:
        y[:nin] *= np.linspace(0, 1, nin)[:, None] ** 2
    if nout > 1:
        y[-nout:] *= np.linspace(1, 0, nout)[:, None] ** 2
    at = a['at'] if a['peak'] is None else a['peak'] - env_peak(y)
    return y * 10 ** (a['db'] / 20), at


def limit(y, ceil, look=0.004, release=0.10):
    """Its peaks held under the ceiling by turning it down round them (looked for 4 ms ahead, let back up over 0.1 s):
    the wave is not flattened, which an mp3 would overshoot, and a dense blast keeps its weight."""
    pk = ndimage.maximum_filter1d(np.max(np.abs(y), axis=1), size=2 * int(look * SR) + 1, mode='constant')
    need = np.minimum(1.0, ceil / np.maximum(pk, 1e-9))
    g = np.empty_like(need)
    a, cur = np.exp(-1.0 / (release * SR)), 1.0
    for i in range(len(need)):
        cur = min(need[i], 1.0 - (1.0 - cur) * a)
        g[i] = cur
    g = ndimage.uniform_filter1d(ndimage.minimum_filter1d(g, size=int(look * SR) + 1), size=int(look * SR) + 1)
    return y * g[:, None]


def make(src_dir, name):
    p = PIECES[name]
    parts = [layer(src_dir, a) for a in p['layers']]
    early = min(at for _, at in parts)
    lead = max(0.0, -early)                                 # (a layer that would begin before the piece: the piece begins earlier)
    n = max(int((at + lead) * SR) + len(y) for y, at in parts)
    mix = np.zeros((n, 2))
    for y, at in parts:
        i = int((at + lead) * SR)
        mix[i:i + len(y)] += y
    if p.get('cut'):                                        # silent from there: what comes next is another piece's
        c = int((p['cut'] + lead) * SR)
        mix = mix[:c]
        k = int(0.012 * SR)
        mix[-k:] *= np.linspace(1, 0, k)[:, None]
    if not p['stereo']:
        mix = mix.mean(1, keepdims=True)
    # levelled: its loudest 0.1 s (as a phone's speaker gives it) at `loud` dB, its peak under the ceiling (a soft
    # knee first: the big ones are dense)
    mix = signal.sosfiltfilt(signal.butter(2, p.get('hp', 45), 'hp', fs=SR, output='sos'), mix, axis=0)
    w = int(SR * 0.1)
    heard = signal.sosfiltfilt(signal.butter(2, [120, 9000], 'bp', fs=SR, output='sos'), mix, axis=0)
    rms = np.sqrt(np.max(np.convolve((heard ** 2).mean(1), np.ones(w) / w, 'valid')))
    mix *= 10 ** (p['loud'] / 20) / max(1e-9, rms)
    ceil = 10 ** (CEILING / 20)
    mix = limit(mix, ceil)
    top = p['top'] + lead
    mp3 = os.path.join(OUT, name + '.mp3')
    for _ in range(3):
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(mix.shape[1]), '-i', '-',
                        '-codec:a', 'libmp3lame', '-b:a', STEREO_RATE if p['stereo'] else MONO_RATE, '-map_metadata', '-1', mp3],
                       input=mix.astype(np.float32).tobytes(), check=True)
        back = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', mp3, '-f', 'f32le', '-ar', str(SR), '-'],
                                            capture_output=True, check=True).stdout, np.float32)
        pk = np.max(np.abs(back))
        if pk <= ceil * 1.01:
            break
        mix *= ceil / pk
    loud = 20 * np.log10(max(1e-9, np.sqrt(np.max(np.convolve((mix ** 2).mean(1), np.ones(w) / w, 'valid')))))
    print("  %-13s top %.3f s   %5.2f s   loudest 0.1 s %6.1f dB   peak %5.1f dB   at %.2f s   %s   %d kB"
          % (name, top, len(mix) / SR, loud, 20 * np.log10(np.max(np.abs(mix))), env_peak(np.repeat(mix, 2, 1) if mix.shape[1] == 1 else mix),
             'stereo' if p['stereo'] else 'mono', os.path.getsize(mp3) // 1024))
    return mix, top


if __name__ == '__main__':
    if len(sys.argv) < 2:
        sys.exit('python tools/make-gym-sounds.py SOURCE_DIR [name ...]      (the header says the rest)')
    src_dir, names = sys.argv[1], sys.argv[2:] or list(PIECES)
    os.makedirs(src_dir, exist_ok=True)
    os.makedirs(OUT, exist_ok=True)
    for name in names:
        make(src_dir, name)
