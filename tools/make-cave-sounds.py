# make-cave-sounds.py  —  what is heard in the caves' kit rooms, made from the user's own ElevenLabs takes
#
# Writes assets/audio/ambience/cave-N.mp3, cavewater-N.mp3, torch-N.mp3 and their three layers into
# assets/audio/ambience.json (every other layer there kept as it is), and her steps on a cave's stone,
# assets/audio/cave/step-N.mp3. Run from the repository's root:
#
#   python3 tools/make-cave-sounds.py  SOURCE_DIR
#
#   SOURCE_DIR  her takes as she downloaded them (30 Nov 2026; ElevenLabs' sound effects, v3; README has the words each
#               was asked for with), named here for what they are. They are not kept in the repository.
#                 dirt.mp3        one soft footstep on packed dirt (2 s: the step at 0.25 s), her steps since 30 Nov 2026 evening
#                 step.mp3        one soft footstep on a cave's stone floor (2 s: the step at 0.35 s, then its echo): her steps before
#                 cavern-1.mp3 .. cavern-3.mp3   a vast cavern's air: a low wind in great chambers, drops echoing far off (30 s each)
#                 calm.mp3        a calmer cave: a soft steady rush as of water far off, a drop now and then (25 s)
#                 torch-1.mp3 .. torch-4.mp3     a torch burning, close: its flutter, small crackles (30 s each)
# (needs ffmpeg with libmp3lame, numpy and scipy.)
#
# WHAT SHE ASKED (30 Nov 2026): "ช่วยเลเยอร์เสียงให้เข้ากับบรรยากาศด้วยนะ บางจุดมีน้ำก็มีเสียงน้ำ บางจุดไม่มีก็ไม่ต้องใส่ ...
# ใกล้ไฟก็ให้ได้ยินไฟ": water heard where there is water and not where there is none, a fire heard near it. But every one
# of her cave takes has water dripping in it. So the drops are taken OUT of the cavern takes (SPLIT, below): what is
# left is the cave's air, heard everywhere; the drops themselves go, with the calm take's rush, into the layer heard
# only near water. cave-room-air.js says where each layer is heard; ambience.js plays them.
#
# WHAT IS DONE
#   SPLIT  a cavern take as its air and its drops. Over SPLIT_LOW Hz (the wind and the cave's rumble lie under it: not
#          touched), each pitch's steady level is found (the 30th hundredth of its level over the 4 s round each moment);
#          what stands SPLIT_OVER times above it is a drop and its echo: in the air it is brought down to that steady
#          level (not cut out: no hole is left), and what was taken off is the drops. A take's first and last 2.5 s (it
#          fades in and out there) are not used.
#   cave       the air all round: cavern-3's and cavern-2's air, both sides kept (they are wide). Two loops, heard in turn.
#   cavewater  near water: the calm take's rush (less what lies under WATER_HP Hz: its hum, which the air has already)
#              and over WATER_LP, a hiss) with the drops of a cavern take laid over it, DRIPS_OVER dB over the rush. Two loops (cavern-1's drops,
#              cavern-3's). Mono: it has a place.
#   torch      near a fire: three of her torches, each a stretch where its flame holds steady (each take has a moment or
#              two where it all but goes out: heard every time round, it would be a tic). Less what lies under TORCH_HP
#              Hz (a phone's speaker gives nothing there, and it was most of the take), its crackle lifted a little
#              (TORCH_LIFT dB over 2.5 kHz, nothing over TORCH_LP), so a fire is heard as a fire on a phone; its loudest pops rounded off
#              (TORCH_SOFT). Mono.
#   Each loop levelled as tools/make-ambience.py levels the air's (LEVEL, PLAIN, CEILING: the same numbers), so a cave's
#   layers sit with the village's. A loop's end need not meet its start: ambience.js fades each playing into the next.
#   step-1 .. step-6   her one step, six ways: only the step itself (not what rang on after it: long steps were not
#              wanted in the boss hall, "เสียงยาว"), each take a little lower or higher and duller or brighter than
#              the others (STEPS), its start eased in over STEP_ATTACK, 2 dB softer to the ear than her other
#              footfalls (STEP_LOUD). Which take (STEP_TAKE): first her step on stone; she asked for a soft low thud
#              ("อยากได้เสียงเดินเบา ทุ้มต่ำ เหมือนเสียงตุบๆๆ") and it was played a quarter slower with its click cut
#              off; then she had a new take made, a step on packed dirt ("สร้างเสียงใหม่ ... อยากได้แบบเดินบนพื้นดิน"),
#              and chose it ("เอาอันนี้"): low by itself (its middle ~225 Hz, three quarters under 200), so played
#              near its own pitch, only its highest grit softened. step-sounds.js plays them where a kit room's
#              floor is stone or a trodden way (cave-room.html gives them to it: own.stone, own.earth).
# Nothing here was heard as it was made: only measured. To tune by ear: the numbers below, then run it again and raise
# MADE in cave-room-air.js (her steps are fetched with ?v=MADE; phones keep the old ones otherwise).

import sys, os, json, subprocess
import numpy as np

SR = 44100
LEVEL = -30.0             # dB, A-weighted: every loop's loudness where it is loud        } tools/make-ambience.py's own
PLAIN = -20.0             # dB: no loop's plain level where it is loud over this           }
CEILING = -2.0            # dB: no loop's peak over this                                   }
STEREO_RATE, MONO_RATE = '96k', '64k'
STEP_LOUD = -35.0         # dB, A-weighted, a step's loudest 50 ms: 2 dB under her footfalls in the pack as they are to the
                          # ear (-32 to -34; it was -33 until she asked for it soft: "เบา"). Weighted, not plain: levelled
                          # plain, as the boss hall's are, so low a step comes out far under them to the ear
STEP_CEILING = -1.5

SPLIT_LOW, SPLIT_FULL = 450.0, 900.0      # Hz: nothing under the first is touched; from the second up, all of a drop is taken
SPLIT_OVER = 2.2          # times its pitch's steady level: what stands this far above it is a drop
SPLIT_EDGE = 2.5          # s: a take's first and last so much are not used
WATER_HP, WATER_LP = 400, 7000      # Hz: the rush's (over the second it was a hiss, and hiss is not liked: "เสียงซ่าๆ ในเกมมันดัง")
DRIPS_OVER = 3.0          # dB, A-weighted, where each is loud: the drops over the rush
TORCH_HP, TORCH_LP, TORCH_LIFT = 150, 8000, 3.0
TORCH_SOFT = -8.0         # dB: a torch's pops are rounded off toward this (one stood 25 dB over its flame, and held the whole loop down)
AIR_HP = 70               # Hz: the air's (under it a phone gives nothing, and headphones only a pressure)

# the cave's air: (the cavern take, from s, seconds)
CAVE = [('cavern-3', 2.5, 23.0), ('cavern-2', 2.5, 20.5)]
# near water: (the calm take from s, the cavern take whose drops, from s), each SECS long
WATER_SECS = 21.0
WATER = [(1.0, 'cavern-1', 2.5), (3.6, 'cavern-3', 2.5)]
# near a fire: (the torch take, from s, seconds): where its flame holds steady
TORCH = [('torch-1', 3.0, 13.5), ('torch-3', 1.0, 14.5), ('torch-4', 8.0, 17.0)]
# her step: which take, where the step begins in it (a few ms before the foot is down), and each of the six: (seconds of
# the take kept, played at this rate, nothing over this Hz). The take on stone was 'step' from 0.340, as it came at rates
# 0.92 to 1.06 up to 5.5–8 kHz, then as a thud at 0.69–0.80 up to 620–760 Hz
STEP_TAKE, STEP_FROM, STEP_FADE, STEP_ATTACK = 'dirt', 0.243, 0.08, 0.003
STEPS = [(0.200, 1.00, 3000), (0.215, 0.95, 2600), (0.190, 1.05, 3400), (0.205, 0.97, 2800), (0.195, 1.03, 3200), (0.220, 0.92, 2400)]

db = lambda v: 20 * np.log10(max(float(v), 1e-12))
amp = lambda d: 10 ** (d / 20)


def read(path, start=None, secs=None, chain=None, ch=2):
    """a take (or so much of it) as two channels of floats; chain: ffmpeg's filters, if any. (ch 1: a mono file read
    back as it is; as two channels ffmpeg gives each 3 dB less)"""
    cmd = ['ffmpeg', '-v', 'error']
    if start is not None: cmd += ['-ss', str(start), '-t', str(secs)]
    cmd += ['-i', path]
    if chain: cmd += ['-af', chain]
    raw = subprocess.run(cmd + ['-f', 'f32le', '-ac', str(ch), '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).astype(np.float64).reshape(-1, ch)


def passed(x, hz, kind='hp'):
    """x less what lies under hz (kind 'hp') or over it ('lp')"""
    from scipy.signal import butter, sosfiltfilt
    return sosfiltfilt(butter(4, hz, kind, fs=SR, output='sos'), x, axis=0)


def a_weighted(x):
    f = np.fft.rfftfreq(len(x), 1 / SR)
    f2 = f * f
    a = (12194.0 ** 2 * f2 * f2) / ((f2 + 20.6 ** 2) * np.sqrt((f2 + 107.7 ** 2) * (f2 + 737.9 ** 2)) * (f2 + 12194.0 ** 2) + 1e-30)
    return np.fft.irfft(np.fft.rfft(x) * a * amp(2.0), len(x))


def where_loud(x, secs=0.4, q=95):
    """x's level where it is loud: the q-th hundredth of its RMS over windows of that length"""
    n = int(secs * SR)
    c = np.concatenate(([0.0], np.cumsum(x * x)))
    rms = np.sqrt(np.maximum(0, (c[n::n // 4] - c[:-n:n // 4]) / n))
    return float(np.percentile(rms, q))


def split(m):
    """one channel of a cavern take as (its air, its drops): SPLIT, above"""
    from scipy.signal import stft, istft
    from scipy.ndimage import percentile_filter, uniform_filter, maximum_filter
    n, hop, k = 2048, 512, 8
    f, _, Z = stft(m, fs=SR, nperseg=n, noverlap=n - hop)
    M = np.abs(Z)
    T = M.shape[1] // k * k
    G = M[:, :T].reshape(M.shape[0], -1, k).mean(axis=2)                 # (93 ms at a time: the slow level is found on that)
    w = max(3, int(round(4.0 / (k * hop / SR))) | 1)
    B = np.repeat(percentile_filter(G, 30, size=(1, w), mode='nearest'), k, axis=1)
    if B.shape[1] < M.shape[1]: B = np.concatenate([B, np.repeat(B[:, -1:], M.shape[1] - B.shape[1], axis=1)], axis=1)
    B = uniform_filter(B, size=(5, 1), mode='nearest') * 1.25            # (a 30th hundredth is under the middle of noise)
    S = uniform_filter(M, size=(3, 5), mode='nearest')                   # the level round each point: a drop stands out of it
    ev = maximum_filter((S > B * SPLIT_OVER).astype(float), size=(5, 9))      # ... and a little round it
    ev = uniform_filter(ev, size=(3, 5), mode='nearest')
    ramp = np.clip((f - SPLIT_LOW) / (SPLIT_FULL - SPLIT_LOW), 0, 1)[:, None]
    air = M + (np.minimum(M, B) - M) * ev * ramp
    ph = Z / np.maximum(M, 1e-12)
    fit = lambda y: y[:len(m)] if len(y) >= len(m) else np.pad(y, (0, len(m) - len(y)))
    return fit(istft(ph * air, fs=SR, nperseg=n, noverlap=n - hop)[1]), fit(istft(ph * (M - air), fs=SR, nperseg=n, noverlap=n - hop)[1])


def cut(x, start, secs):
    a = int(start * SR)
    return x[a:a + int(secs * SR)]


def levelled(y, soft=None):
    """a loop at the air's one loudness (tools/make-ambience.py's rule); soft (dB): its peaks rounded off toward that
    instead of holding all of it down"""
    mono = y.mean(axis=1)
    g = min(amp(LEVEL) / where_loud(a_weighted(mono)), amp(PLAIN) / where_loud(mono))
    if soft is None: return y * min(g, amp(CEILING) / np.abs(y).max()), min(g, amp(CEILING) / np.abs(y).max())
    y, c = y * g, amp(soft)
    return np.sign(y) * np.where(np.abs(y) < c * 0.5, np.abs(y), c * 0.5 + c * 0.5 * np.tanh((np.abs(y) - c * 0.5) / (c * 0.5))), g


def write(mp3, y):
    ch = y.shape[1]
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(ch), '-i', '-',
                    '-codec:a', 'libmp3lame', '-b:a', STEREO_RATE if ch == 2 else MONO_RATE, '-map_metadata', '-1', mp3],
                   input=np.clip(y, -1, 1).astype('<f4').tobytes(), check=True)


def main():
    if len(sys.argv) != 2:
        sys.exit('usage: python3 tools/make-cave-sounds.py SOURCE_DIR')
    src = sys.argv[1]
    take = lambda name: os.path.join(src, name + '.mp3')
    for name in [STEP_TAKE, 'calm'] + sorted({c[0] for c in CAVE} | {w[1] for w in WATER} | {t[0] for t in TORCH}):
        if not os.path.isfile(take(name)): sys.exit('not found: ' + take(name))
    air_dir, step_dir = os.path.join('assets', 'audio', 'ambience'), os.path.join('assets', 'audio', 'cave')
    os.makedirs(air_dir, exist_ok=True); os.makedirs(step_dir, exist_ok=True)
    layers, total = {'cave': [], 'cavewater': [], 'torch': []}, 0
    print('%-10s %-12s %6s %8s %7s %6s %6s' % ('layer', 'loop', 'secs', 'gain', 'loud', 'peak', 'kB'))

    def put(layer, name, y, soft=None):
        nonlocal total
        y, g = levelled(y, soft)
        mp3 = os.path.join(air_dir, name + '.mp3')
        write(mp3, y)
        back = read(mp3, ch=y.shape[1])
        size = os.path.getsize(mp3); total += size
        layers[layer].append({'file': 'ambience/%s.mp3' % name, 'secs': round(len(y) / SR, 3)})
        print('%-10s %-12s %6.2f %+7.1fdB %6.1fdB %5.1fdB %5.0f%s' % (layer, name, len(y) / SR, db(g), db(where_loud(a_weighted(back.mean(axis=1)))), db(np.abs(back).max()), size / 1000, '  mono' if y.shape[1] == 1 else ''))

    # ---- the cavern takes, each side split into its air and its drops (and the drops of both sides together)
    airs, drips = {}, {}
    for name in sorted({c[0] for c in CAVE} | {w[1] for w in WATER}):
        x = read(take(name))
        if len(x) / SR < SPLIT_EDGE * 2 + 5: sys.exit('too short to split: ' + take(name))
        a0, d0 = split(x[:, 0]); a1, d1 = split(x[:, 1])
        airs[name] = np.stack([a0, a1], axis=1); drips[name] = (d0 + d1) / 2

    # ---- the cave's air, all round
    for i, (name, start, secs) in enumerate(CAVE):
        if start < SPLIT_EDGE or start + secs > len(airs[name]) / SR - SPLIT_EDGE: sys.exit('cave-%d: outside what %s may give' % (i + 1, name))
        put('cave', 'cave-%d' % (i + 1), passed(cut(airs[name], start, secs), AIR_HP))

    # ---- near water: the calm take's rush, a cavern's drops over it
    calm = passed(passed(read(take('calm')).mean(axis=1), WATER_HP), WATER_LP, 'lp')
    for i, (at, name, start) in enumerate(WATER):
        rush, drops = cut(calm, at, WATER_SECS), cut(drips[name], start, WATER_SECS)
        if len(rush) < int(WATER_SECS * SR) or len(drops) < int(WATER_SECS * SR): sys.exit('cavewater-%d: its takes are too short' % (i + 1))
        drops = drops * (where_loud(a_weighted(rush)) * amp(DRIPS_OVER) / where_loud(a_weighted(drops)))
        put('cavewater', 'cavewater-%d' % (i + 1), (rush + drops)[:, None])

    # ---- near a fire
    for i, (name, start, secs) in enumerate(TORCH):
        y = read(take(name), start, secs, 'highpass=f=%d:poles=2,highpass=f=%d:poles=2,treble=g=%g:f=2500,lowpass=f=%d:poles=2' % (TORCH_HP, TORCH_HP, TORCH_LIFT, TORCH_LP))
        put('torch', 'torch-%d' % (i + 1), y.mean(axis=1)[:, None], TORCH_SOFT)

    # ---- the three layers into ambience.json, the rest of it kept
    path = os.path.join('assets', 'audio', 'ambience.json')
    with open(path) as f: meta = json.load(f)
    meta['layers'].update(layers)
    with open(path, 'w') as f:
        json.dump(meta, f, separators=(',', ':'))
        f.write('\n')

    # ---- her steps
    print('\n%-10s %6s %6s %8s %7s %6s %5s' % ('step', 'secs', 'rate', 'gain', 'loud', 'peak', 'kB'))
    n50 = int(0.05 * SR)
    for i, (secs, rate, lp) in enumerate(STEPS):
        chain = 'asetrate=%d,aresample=%d,highpass=f=60:poles=2,lowpass=f=%d:poles=2,lowpass=f=%d:poles=2' % (round(SR * rate), SR, lp, lp)
        y = read(take(STEP_TAKE), STEP_FROM, secs, chain).mean(axis=1)
        fi, fo = int(STEP_ATTACK * SR), min(len(y) // 2, int(STEP_FADE * SR))
        y[:fi] *= np.sin(np.linspace(0, np.pi / 2, fi)) ** 2; y[-fo:] *= np.cos(np.linspace(0, np.pi / 2, fo)) ** 2
        w = a_weighted(np.concatenate([np.zeros(SR // 4), y, np.zeros(SR // 4)]))      # (room either side: the weighting is done round a loop)
        c = np.concatenate(([0.0], np.cumsum(w * w)))
        loud = np.sqrt(np.max((c[n50:] - c[:-n50]) / n50))
        g = min(amp(STEP_LOUD) / loud, amp(STEP_CEILING) / np.abs(y).max())
        mp3 = os.path.join(step_dir, 'step-%d.mp3' % (i + 1))
        write(mp3, (y * g)[:, None])
        back = read(mp3, ch=1).mean(axis=1)
        size = os.path.getsize(mp3); total += size
        print('%-10s %6.3f %6.2f %+7.1fdB %6.1fdB %5.1fdB %5.1f' % ('step-%d' % (i + 1), len(y) / SR, rate, db(g), db(loud * g), db(np.abs(back).max()), size / 1000))
    print('\n%.2f MB in all (a layer is fetched only when it is first heard; her steps as the page comes up)' % (total / 1e6))


if __name__ == '__main__':
    main()
