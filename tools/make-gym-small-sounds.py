#!/usr/bin/env python3
# make-gym-small-sounds.py  —  the gym's small sounds: what was seen and not heard (vfx-gym.html, 8 Dec 2026)
#
# ("ไล่เก็บ พวก เสียง เล็กๆ กันดี กว่า เช่นเสียง พุ่งน้ำแข็ง เสียง ตอน ชาจ เสียง คลื่น ดีเทล เสียงเล็กๆ".) Every move of the
# gym was cast headless with every kit's calls written down beside every sound told (the VFX against the sound, move by
# move), and what was seen with nothing heard for it is what these are for:
#   ice    each crystal of the combo shooting out (one sound was heard for a beat of two or three); the slash of every
#          beat (คลื่นฟัน) and the frost wind round her feet on beats 3 and 4; the sky rain's crystals freezing into being
#          and shooting down, silent until the great one landed
#   water  the slash of every beat; the water swirling round her on beat 4; each level of the held lance (ตอนชาร์จ)
#   fire   each level of the held charge (a flare, over the ground's crack it had); her leap off the ground on beat 4
# vfx-gym-sounds.js says when each is heard (swing, gust, dart, form, hail, step, leap).
#
#   python3 tools/make-gym-small-sounds.py TAKES.wav [--ground DIR] [piece ...]
#                                                  writes assets/audio/gym/<piece>.mp3 (all, or those named), and prints
#                                                  each piece's top
#
#   TAKES.wav  her ElevenLabs takes, all forty in one file as they were laid on her flow (not in the repo, as none of her
#              takes are): "loria-small-sounds-takes.wav" on "Loria – เสียงเล็กๆ (vfx-gym)", flow CPpnMOUw8XQm4O9WvAuE.
#              No agent can fetch from ElevenLabs: she downloads it there and sends it. Each take mixed down to one channel,
#              48 kHz, one gain for all of them (x 0.7705: their loudest, +2.0 dBFS, brought to 0.97); where each lies: TAKES.
#   DIR        the water's ground takes (THE WATER'S GROUND, below) as she downloaded them from the same flow: GROUND
#              names each file. A piece whose takes are not given is left as it is in the repository, and said.
#
# THE TAKES (ElevenLabs sound effects v3, prompt influence 0.4, four takes of each, 8 Dec 2026; 132 credits). Each element
#   in the style she chose for it before: the ice "น้ำแข็งเวท กรุบ คม" (crunchy and crisp, a cold wind, nothing shrill or
#   glass), the water "น้ำอนิเมะ RPG", the fire "ไฟเวทแฟนตาซี". What each was asked for, and what was found in it (no
#   agent hears: measured, the loudness every 5 ms, where the energy lies, how glassy (tools/make-gym-sounds.py, NO GLASS)):
#     icedart    0.6 s  "Ice shard thrown fast past the ear, very short sharp cold air whoosh with a crisp crunchy frost tick,
#                        not shrill, no glass"   a burst 0.1 s long at 0.06 to 0.18 s, most of it 200 Hz to 1 kHz; glassy
#                        0.14 to 0.17. Kept 1, 2, 4 (the 3rd is 0.07 s and gone)
#     iceslash   0.8 s  "Quick magic slash through freezing air, swift cold whoosh trailing into a fine crisp frost crackle,
#                        not shrill, no glass"   1: a whoosh from its start, loudest at 0.09 s, gone by 0.4; 2: begins at its
#                        loudest, nearly all over 6 kHz (a hiss); 3: a swish rising from 0.17 s to 0.26 s, half of it under
#                        200 Hz; 4: from its start, loudest at 0.13 s, airy (3 to 12 kHz). Kept 1 and 4
#     icegust    1.0 s  "Short swirl of icy wind gusting around close to the ground, soft cold whoosh with light frost
#                        crunch"   quiet takes (their loudest -23 to -29 dBFS): a swell to 0.2 to 0.45 s dying over the rest.
#                        Kept 1 and 3
#     iceform    0.8 s  "Ice crystal freezing solid in an instant, short crunchy creaking crackle of ice forming, close-mic,
#                        not shrill, no glass"   crackle, all of it 1 to 12 kHz, in bursts over 0.6 s; glassy 0.17 to 0.26
#                        (the 3rd the most). Kept 1, 2, 4, each where its bursts are thickest
#     icerain    2.0 s  "Volley of ice shards streaking down from the sky, dense rushing cold whoosh with light crunchy
#                        crackle, steady, not shrill, no glass"   not steady: each a rush coming down to its loudest at
#                        0.74 to 1.19 s and gone 0.3 s on. Kept 2, the longest rise (from 0.05 s)
#     waterslash 0.8 s  "Quick swing of a water whip through the air, fast wet whoosh with a light splash of spray, anime
#                        RPG attack"   splashes more than whooshes: 1 and 3 over in 0.15 s; 2 a burst at 0.11 to 0.2 s;
#                        4 from its start, dying over 0.3 s. Kept 2 and 4
#     waterswirl 1.0 s  "Water swirling rapidly around in a circle, quick rushing wet whoosh, anime RPG magic"   held 0.1 to
#                        0.35 s, gone by 0.7; 1 seven tenths under 200 Hz (a phone gives nothing of it). Kept 2 and 4
#     watersurge 0.8 s  "Magic water power-up surge, quick pressurized rush of water swelling up, short, anime RPG charge
#                        level up"   all four full from their start for 0.4 s, then dying. Kept 1 and 2
#     fireflare  0.8 s  "Magic fire flaring up in the hand, quick fiery whoomp with crackling sparks, fantasy power-up,
#                        short"   all four nearly all under 200 Hz (77 to 84 %): a whomp a phone barely gives, no crackle
#                        to speak of. Kept 1 and 4, lifted over 700 Hz, with the gym's own sparks (fire-sparks) on them
#     fireleap   0.8 s  "Fiery magic jump, quick burst of flame and a rushing air whoosh upward, fantasy"   a rush to its
#                        loudest at 0.1 to 0.31 s, under 1 kHz. Kept 1 and 2, lifted as the flares
#
# THE WATER'S GROUND (the same evening). Heard in the gym, the drops and trickle left on the ground for four seconds
#   after the lance, the rain's great spear and the beam (water-puddle, tools/make-gym-sounds.py's, from her drip takes)
#   were no good: "เสียง พื้น น้ำ อะ ใช้ไม่ได้ ต้องแก้"; asked, she chose new takes with ElevenLabs. Three ways, four
#   takes of each, 1.5 s, prompt influence 0.4 (60 credits), each asked for "no dripping, no trickle":
#     groundA  "Splash of water washing out across stone ground and settling, short wet sweep that fades out, anime RPG
#              water magic"   each full from its start (its loudest by 0.15 s), dying away by 0.8 to 1.0 s; 1 to 3 kHz
#     groundB  "Fine spray of water raining back down onto the ground after a big splash, soft short shower fading
#              quickly, anime RPG water magic"   1 and 4 full from their start and dying by 1.1 s; 2 and 3 a quiet
#              shower that never dies (not used)
#     groundC  "Magic water settling into the ground after a splash, soft bubbling fizz fading out, anime RPG water
#              magic, gentle"   dying by 0.8 to 1.1 s (kept on the flow, not used: she can ask for it)
#   None glassy (0.19 to 0.26). The ground's wave washing out is seen, and the spray thrown up coming down: each piece
#   is a wash with a spray laid on it a moment later (water-puddle-1, -2; vfx-gym-sounds.js plays them in turn), 1.3 s
#   in all where the old was four.
#
# WHAT IS DONE to each (PIECES, below): the take cut (from, to: s of the take), less what lies under `hp` Hz, `lift` dB
# more over 700 Hz (the fire's), faded in over 3 ms (where cut into) and out over its last `fade` share; the gym's own
# fire-sparks laid on the fire's, `sparks` dB under and 20 ms in (a piece of `layers`: each take cut and laid `at` s in,
# so many dB under the first); then levelled as the gym's pieces are (its loudest
# 0.1 s between 120 Hz and 9 kHz at `loud` dB: the new are small, so under what they go with: a cast -17, a flight -21,
# a crackle -24), its peak under CEILING, an mp3 of 64 kb/s, one channel. Its `top` (printed; vfx-gym-sounds.js' PIECES
# has the same numbers) is its moment: the crest of a whoosh (its loudest 10 ms), or, for what is told only as it
# happens (a level of a charge, a crystal forming: moment='attack'), when it first reaches half its loudest; the sky
# rain's rush (moment='start') is begun with its first crystal and swells as they come down (its crest 0.69 s on).
import os
import subprocess
import sys

import numpy as np
from scipy import ndimage, signal

SR = 48000
CEILING = -1.5
HERE = os.path.dirname(os.path.abspath(__file__))
GYM = os.path.join(HERE, '..', 'assets', 'audio', 'gym')

TAKES = {   # take: where it begins in the takes' file (samples at 48 kHz), how long
    'icedart-1': (12000, 28800), 'icedart-2': (52800, 28800), 'icedart-3': (93600, 28800), 'icedart-4': (134400, 28800),
    'iceslash-1': (175200, 38400), 'iceslash-2': (225600, 38400), 'iceslash-3': (276000, 38400), 'iceslash-4': (326400, 38400),
    'icegust-1': (376800, 48000), 'icegust-2': (436800, 48000), 'icegust-3': (496800, 48000), 'icegust-4': (556800, 48000),
    'iceform-1': (616800, 38400), 'iceform-2': (667200, 38400), 'iceform-3': (717600, 38400), 'iceform-4': (768000, 38400),
    'icerain-1': (818400, 96000), 'icerain-2': (926400, 96000), 'icerain-3': (1034400, 96000), 'icerain-4': (1142400, 96000),
    'waterslash-1': (1250400, 38400), 'waterslash-2': (1300800, 38400), 'waterslash-3': (1351200, 38400), 'waterslash-4': (1401600, 38400),
    'waterswirl-1': (1452000, 48000), 'waterswirl-2': (1512000, 48000), 'waterswirl-3': (1572000, 48000), 'waterswirl-4': (1632000, 48000),
    'watersurge-1': (1692000, 38400), 'watersurge-2': (1742400, 38400), 'watersurge-3': (1792800, 38400), 'watersurge-4': (1843200, 38400),
    'fireflare-1': (1893600, 38400), 'fireflare-2': (1944000, 38400), 'fireflare-3': (1994400, 38400), 'fireflare-4': (2044800, 38400),
    'fireleap-1': (2095200, 38400), 'fireleap-2': (2145600, 38400), 'fireleap-3': (2196000, 38400), 'fireleap-4': (2246400, 38400),
}
GROUND = {  # the water's ground takes, as she downloaded them ("ElevenLabs_12_files.zip"; matched to the flow's by their loudness)
    'groundA-1': 'ElevenLabs_audio_elevenlabs-sound-effects-v3_Splash of water_2026-12-08T10-21-21.mp3',
    'groundA-2': 'ElevenLabs_audio_elevenlabs-sound-effects-v3_Splash of water_2026-12-08T10-21-21 (2).mp3',
    'groundA-3': 'ElevenLabs_audio_elevenlabs-sound-effects-v3_Splash of water_2026-12-08T10-21-46.mp3',
    'groundA-4': 'ElevenLabs_audio_elevenlabs-sound-effects-v3_Splash of water_2026-12-08T10-21-38.mp3',
    'groundB-1': 'ElevenLabs_audio_elevenlabs-sound-effects-v3_Fine spray of w_2026-12-08T10-21-21.mp3',
    'groundB-2': 'ElevenLabs_audio_elevenlabs-sound-effects-v3_Fine spray of w_2026-12-08T10-21-40.mp3',
    'groundB-3': 'ElevenLabs_audio_elevenlabs-sound-effects-v3_Fine spray of w_2026-12-08T10-21-46.mp3',
    'groundB-4': 'ElevenLabs_audio_elevenlabs-sound-effects-v3_Fine spray of w_2026-12-08T10-21-38.mp3',
    'groundC-1': 'ElevenLabs_audio_elevenlabs-sound-effects-v3_Magic water set_2026-12-08T10-21-20.mp3',
    'groundC-2': 'ElevenLabs_audio_elevenlabs-sound-effects-v3_Magic water set_2026-12-08T10-21-46.mp3',
    'groundC-3': 'ElevenLabs_audio_elevenlabs-sound-effects-v3_Magic water set_2026-12-08T10-21-47.mp3',
    'groundC-4': 'ElevenLabs_audio_elevenlabs-sound-effects-v3_Magic water set_2026-12-08T10-21-31.mp3',
}
# piece: take, (from, to) s of the take, fade-out share, hp Hz, loud dB, and for the fire: lift dB, sparks (piece, dB under)
PIECES = {
    'ice-dart-1':    dict(take='icedart-1', cut=(0.040, 0.340), fade=0.45, hp=90, loud=-21.0),
    'ice-dart-2':    dict(take='icedart-2', cut=(0.050, 0.320), fade=0.45, hp=90, loud=-21.0),
    'ice-dart-3':    dict(take='icedart-4', cut=(0.130, 0.420), fade=0.45, hp=90, loud=-21.0),
    'ice-slash-1':   dict(take='iceslash-1', cut=(0.000, 0.450), fade=0.40, hp=90, loud=-20.0),
    'ice-slash-2':   dict(take='iceslash-4', cut=(0.000, 0.500), fade=0.40, hp=90, loud=-20.0),
    'ice-gust-1':    dict(take='icegust-1', cut=(0.000, 0.650), fade=0.40, hp=90, loud=-22.0),
    'ice-gust-2':    dict(take='icegust-3', cut=(0.000, 0.650), fade=0.40, hp=90, loud=-22.0),
    'ice-form-1':    dict(take='iceform-1', cut=(0.130, 0.500), fade=0.30, hp=200, loud=-24.0, moment='attack'),
    'ice-form-2':    dict(take='iceform-2', cut=(0.190, 0.560), fade=0.30, hp=200, loud=-24.0, moment='attack'),
    'ice-form-3':    dict(take='iceform-4', cut=(0.100, 0.470), fade=0.30, hp=200, loud=-24.0, moment='attack'),
    'ice-rain':      dict(take='icerain-2', cut=(0.050, 1.400), fade=0.30, hp=90, loud=-21.0, moment='start'),
    'water-slash-1': dict(take='waterslash-2', cut=(0.090, 0.480), fade=0.40, hp=90, loud=-20.0),
    'water-slash-2': dict(take='waterslash-4', cut=(0.000, 0.420), fade=0.40, hp=90, loud=-20.0),
    'water-swirl-1': dict(take='waterswirl-2', cut=(0.020, 0.570), fade=0.40, hp=110, loud=-21.0),
    'water-swirl-2': dict(take='waterswirl-4', cut=(0.000, 0.550), fade=0.40, hp=110, loud=-21.0),
    'water-surge-1': dict(take='watersurge-1', cut=(0.000, 0.500), fade=0.45, hp=90, loud=-20.0, moment='attack'),
    'water-surge-2': dict(take='watersurge-2', cut=(0.000, 0.500), fade=0.45, hp=90, loud=-20.0, moment='attack'),
    'fire-flare-1':  dict(take='fireflare-1', cut=(0.000, 0.500), fade=0.45, hp=100, loud=-20.0, lift=9.0, sparks=('fire-sparks-1', 4.0), moment='attack'),
    'fire-flare-2':  dict(take='fireflare-4', cut=(0.000, 0.500), fade=0.40, hp=100, loud=-20.0, lift=9.0, sparks=('fire-sparks-2', 4.0), moment='attack'),
    'fire-leap-1':   dict(take='fireleap-1', cut=(0.000, 0.550), fade=0.35, hp=100, loud=-19.0, lift=7.0),
    'fire-leap-2':   dict(take='fireleap-2', cut=(0.000, 0.550), fade=0.35, hp=100, loud=-19.0, lift=7.0),
    # the water's ground: a wash, the spray coming down on it (layers: take, at s, (from, to) s of the take, dB)
    'water-puddle-1': dict(layers=[('groundA-2', 0.00, (0.0, 1.10), 0.0), ('groundB-1', 0.18, (0.0, 1.10), -3.0)],
                           fade=0.35, hp=120, loud=-22.0, moment='start'),
    'water-puddle-2': dict(layers=[('groundA-3', 0.00, (0.0, 1.10), 0.0), ('groundB-4', 0.15, (0.0, 1.10), -3.0)],
                           fade=0.35, hp=120, loud=-22.0, moment='start'),
}


def read(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f64le', '-ac', '1', '-ar', str(SR), '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float64).copy()


def heard_rms(y):
    """Its loudest 0.1 s as a phone gives it (120 Hz to 9 kHz), as a level (tools/make-gym-voice.py's)."""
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


def top_of(z, moment='crest'):
    """Its moment, s from its start: its loudest 10 ms (as a phone gives it), or (attack) when it first reaches half that."""
    h = signal.sosfiltfilt(signal.butter(2, [120, 9000], 'bp', fs=SR, output='sos'), z)
    w = int(0.01 * SR)
    e = np.sqrt(np.convolve(h ** 2, np.ones(w) / w, 'same'))
    if moment == 'start':
        return 0.0
    return int(np.argmax(e >= 0.5 * e.max()) if moment == 'attack' else np.argmax(e)) / SR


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
    print(f'  {name:14s} {len(z) / SR:.2f} s  top {top:.3f}  '
          f'{20 * np.log10(max(1e-9, heard_rms(back))):.1f} dB  peak {20 * np.log10(np.max(np.abs(back))):.1f} dB')


def make(takes_file, ground=None, only=None):
    pack = read(takes_file)

    def take(name):
        """A take, whole: from the takes' file, or from the ground's (None: not given)."""
        if name in TAKES:
            at, n = TAKES[name]
            return pack[at:at + n]
        if name in GROUND and ground and os.path.exists(os.path.join(ground, GROUND[name])):
            return read(os.path.join(ground, GROUND[name]))
        return None

    for name, p in PIECES.items():
        if only and name not in only:
            continue
        if 'layers' in p:      # (several takes, each cut and laid `at` s in, so many dB under)
            parts = [(take(t), at, cut, db) for t, at, cut, db in p['layers']]
            if any(y is None for y, *_ in parts):
                print(f'  {name:14s} left as it is: its takes are not given (--ground)')
                continue
            n = max(int(round(at * SR)) + int(round((cut[1] - cut[0]) * SR)) for _, at, cut, _ in parts)
            z = np.zeros(n)
            for y, at, cut, db in parts:
                seg = y[int(round(cut[0] * SR)):int(round(cut[1] * SR))] * 10 ** (db / 20)
                o = int(round(at * SR))
                z[o:o + len(seg)] += seg
            a = 0.0
        else:
            y = take(p['take'])
            a, b = p['cut']
            z = y[int(round(a * SR)):int(round(b * SR))].copy()
        z = signal.sosfiltfilt(signal.butter(2, p['hp'], 'hp', fs=SR, output='sos'), z)
        if p.get('lift'):      # (the fire's: what lies over 700 Hz made so much louder, beside the rest)
            over = signal.sosfiltfilt(signal.butter(2, 700, 'hp', fs=SR, output='sos'), z)
            z = z + (10 ** (p['lift'] / 20) - 1) * over
        if p.get('sparks'):    # (the gym's own sparks on a flare, 20 ms in, so many dB under it once levelled)
            sp_name, under = p['sparks']
            sp = read(os.path.join(GYM, f'{sp_name}.mp3'))
            sp *= heard_rms(z) * 10 ** (-under / 20) / max(1e-9, heard_rms(sp))
            o = int(0.02 * SR)
            m = min(len(sp), len(z) - o)
            z[o:o + m] += sp[:m]
        n = len(z)
        fin, fout = int(0.003 * SR), int(n * p['fade'])
        if a > 0:
            z[:fin] *= np.linspace(0, 1, fin)
        z[n - fout:] *= np.linspace(1, 0, fout) ** 2
        z *= 10 ** (p['loud'] / 20) / max(1e-9, heard_rms(z))
        z = limit(z, 10 ** (CEILING / 20))
        write(z, os.path.join(GYM, f'{name}.mp3'), name, top_of(z, p.get('moment', 'crest')))


if __name__ == '__main__':
    args = sys.argv[1:]
    ground = None
    if '--ground' in args:
        i = args.index('--ground')
        ground = args[i + 1]
        del args[i:i + 2]
    if not args or not os.path.exists(args[0]):
        print(open(__file__, encoding='utf-8').read().split('\nimport ')[0])
        sys.exit(2)
    make(args[0], ground, set(args[1:]) or None)
