# make-gym-sounds.py  —  the gym's skills heard: every file vfx-gym-sounds.js plays
#
# ("มา ทำเสียง ให้ สกิล เรา กัน ค่ะ ใช้ของ ที่เรามี howler.js earshot อะไรก็แล้วแต่ใส่มา ให้หมดเลยค่ะ ถ้าไม่พอ เอา
# eleven lab", 5 Dec 2026: made with earshot. Then, of the fire: "มา ออก แบบ กับ eleven lab กัน เอา ของธาตุไฟค่ะ", and
# with her sixteen takes: "ใส่มา จัดให้หน่อย เลย ค่ะ ทั้ง จังหวะ กระแทก จังหวะร่าย เสียง ambient เสียงวัตถุ เสียง อนุภาค":
# the fire's pieces are her ElevenLabs takes, in those five layers. THE FIRE'S TAKES, below. The ice's too, the same
# evening: THE ICE'S TAKES.)
# Writes assets/audio/gym/<name>.mp3. Run from the repository's root, with earshot's python (it needs numpy, scipy and
# soundfile, which earshot has; ffmpeg with libmp3lame; and earshot itself to render):
#
#   python tools/make-gym-sounds.py SOURCE_DIR [name ...]        all of them, or only the ones named
#
#   SOURCE_DIR  where earshot's renders are kept between runs (not in the repository): each sound a layer names is made
#               there once, as    earshot make --sound <id> --seed 7 -o SOURCE_DIR/<id with _ for />.wav
#               ('<id>@3': its seed 3, another of the same thing: <id>_s3.wav)
#               (earshot: github.com/Leonxlnx/earshot, MIT, the tool the user sent; EARSHOT=/path/to/earshot if it is
#               not on the PATH). Its sounds are computed, the real ones from models learned from public-domain
#               recordings: nothing recorded is shipped, and what it makes is ours to use.
#   TAKES=DIR   where her ElevenLabs takes are, as she downloaded them (SOURCE_DIR/takes if not said; several folders
#               with ':' between them: the fire's and the meteors' came in two downloads). They are not
#               kept in the repository (as the serpent's: tools/make-serpent-sounds.py). A piece that needs one that
#               is not there is left as it is in the repository, and said.
#
# WHAT IS DONE
#   A piece is layers of those renders and takes. Each layer (L, below): a part of one (frm, secs), played slower or
#   faster (rate: lower and longer together), less what lies under hp and over lp (Hz), what lies over tilt's Hz
#   lifted by its dB (her takes are mostly under 400 Hz: a phone gives little of that), faded in and out (fin, fout;
#   pin, pout: each fade's power, 2 if not said, 0.5 where one layer runs on into the next; even: a bed made steady,
#   its swells over so many seconds levelled out; pan: to one side, -1 left to 1 right; bend: its rate going from
#   one to the other as it plays, a thing coming down falling in pitch as it comes), at its gain (db), laid either
#   where it begins (at, s) or so that its own loudest moment falls at `peak` s: that is how a whoosh is made to
#   crest, and a blow to land, exactly at the piece's moment. pre: no more than so many seconds of it kept before that
#   loudest moment (a blow is heard when it is seen: it cannot begin before).
#   The piece is then levelled and written as an MP3, mono (stereo: the long wide ones). Levelled by what a phone's
#   speaker gives of it: its loudest 0.1 s between 120 Hz and 9 kHz is brought to `loud` dB (a boom that is mostly
#   under 100 Hz is heard on a phone by what it has above; nothing is kept under 45 Hz), and its peaks are then held
#   under CEILING by a limiter (limit(), below).
#   `top` is the piece's moment, s into it: the shot leaves her hand, the blow lands. vfx-gym-sounds.js begins each
#   piece so that its top is heard when the thing is seen (its PIECES has the same numbers: change both, and raise
#   its MADE so phones fetch the files again).
#   The phoenix's cry is no bird earshot has: a macaw's scream slowed to a great bird's, an elephant's trumpet under
#   it, and a falling screech made here (screech(), below) for its shape.
#
# THE FIRE'S TAKES (ElevenLabs sound effects v3, 5 Dec 2026; she chose "ไฟเวทแฟนตาซี", and the three plain skills
#   first; four takes of each of four sounds, every one used). What each was asked for, and what was found in it:
#     cast-1..4    1.0 s  "Magic fireball cast, short fiery whoosh with a bright magical shimmer and crackling flame"
#                         a whoosh that crests 0.44 / 0.36 / 0.07 / 0.28 s in, then 0.4 s of flame
#     hit-1..4     1.2 s  "Small magic fireball impact, punchy fire burst with crackling embers and a quick magical
#                         sizzle"      the blow at once (the third: after a 0.2 s rise), then 0.6 s of flame, crackling
#     charge-1..4  2.0 s  "Fire magic charging up, roaring flames swelling with a rising magical hum, then a powerful
#                         fiery launch whoosh"      2: a hum, then the roar from 0.74 s; 3: one long swell, the roar
#                         from 0.74 s; 4: a roar that flutters twelve times a second and dies away; 1: nearly all under
#                         120 Hz (not used: a phone gives nothing of it)
#     boom-1..4    2.5 s  "Huge magical fire explosion, deep booming blast with roaring flames and a sparkling magic
#                         shockwave"      1 and 4: the blast at once; 2 and 3: a blast that swells over 0.2 to 0.4 s
#   THE FIVE LAYERS she named, and what each is made of (vfx-gym-sounds.js says when each is heard):
#     the cast's beat    fire-shot-1..4: each cast take, its crest laid where the orb leaves her hand (the third,
#                        which bursts at once, behind a part of itself played backwards: drawn in, then out).
#                        fire-meteor-1, -2: a charge take's swell drawn out over the 0.96 s the meteor gathers, its roar
#                        where it leaves, and a cast take slowed to a great one on that moment
#     the impact's beat  fire-hit-1..4: each hit take, from its blow. fire-blast-1, -2: the two blasts that land at
#                        once, a hit take's crack on each, and a swelling one rolling behind
#     the thing itself   fire-fly-1, -2: the flame after a cast's crest run on into the flame after a hit's blow: the
#                        fireball in the air, until it lands. fire-fly-big: the fluttering roar, for the meteor
#     its particles      fire-sparks-1, -2: what a cast take has over 3 kHz at its crest, and a spark of earshot's.
#                        fire-embers-1..3, fire-embers-big: what the hits' and a blast's tails have over 2.5 kHz
#                        (their crackle, 30 dB under the blow in the takes: lifted out) with earshot's camp fire
#     what is left       fire-smoulder: two hits' tails slowed. fire-burn: two blasts' tails slowed to a low roar
#     burning            that dies over five seconds, with earshot's large fire and its crackle
#   AND THE GROUND ("น่าจะ มี พวก เสียง หิน แตก กระจายมา ด้วยนะ", the same day): nothing of her takes, earshot's stone.
#   NO GLASS in the charged one ("เอา เสียง แก้วแตก ของ ท่าชาจ ไฟ ออก ค่ะ", the same evening): a plate breaking (in the
#     ground's break) and magic's glitter (in its ember shower) were heard as glass. What rings as glass does is told
#     by measure: of a sound's energy between 2.5 and 10 kHz, the share in its strongest 3 % of frequencies, frame by
#     frame: earshot's glass 0.6 to 0.8, its glitter 0.8, a stone's knock, grit, crackle and her fire 0.14 to 0.3.
#     fire-rocks-1..3    where a small one lands the ground cracks: rock cracking and crumbling, a stone's knock, grit
#     fire-rocks-big-1, -2   the meteor breaks the ground and throws eighteen rocks (vfx-fireball.js): the break under
#                        the blast, then the rocks coming down, each a stone's knock where it lands and again where
#                        it bounces, with grit: rocks(), scatter(), below
#
# THE ICE'S TAKES (ElevenLabs sound effects v3, 5 Dec 2026: "มา ทำ เสียง ให้ท่า น้ำแข็ง กัน ดี กว่า สั่ง eleven lab เอา";
#   on her flow "Loria – เสียงสกิลธาตุน้ำแข็ง (vfx-gym)", 88 credits). Asked, she chose "น้ำแข็งเวท กรุบ คม": ice that
#   cracks and crunches and a cold wind's whoosh, with nothing shrill nor glass in it ("ไม่มีเสียงวิ้งหรือแก้วแตก
#   แหลมๆ"), and four sounds as the fire's, four takes of each (prompt influence 0.4). What each was asked for:
#     icecast-1..4     1.0 s  "Ice magic arrow fired, short sharp whoosh of freezing wind with crisp crackling frost"
#     icehit-1..4      1.2 s  "Small ice spell impact, punchy crunchy crack of packed ice breaking, quick cold hiss"
#     icecharge-1..4   2.0 s  "Ice magic charging up, frost crackling and thick ice creaking as it freezes, rising
#                             cold wind" (the gathering alone: what leaves, a cast take slowed, as the fire's meteor)
#     iceburst-1..4    2.5 s  "Massive ice eruption, huge ice spikes bursting from frozen ground, deep crunching crack
#                             and heavy ice chunks breaking"
#   What was found in them: the casts a whoosh rising from 0.1 s to its crest at 0.20 to 0.30 s, its air gone by 0.4 s;
#   the hits, the 1st and 2nd beginning with a crack (0.073, 0.118 s) and their crunch 0.1 s on, the 3rd and 4th on the
#   blow, all with a crackling tail; the charges risers, crackle over a hiss rising from 0.2 s to their loudest at 1.35
#   to 1.6 s, then stopping dead (the 3rd nearly all under 120 Hz: only its crackles used); the bursts, cracks first
#   (0.28 to 0.7 s in), then the eruption (from 0.67 / 0.47 / 0.325 / 0.85 s), then cracks trailing. None rings as
#   glass: glassiness (NO GLASS, above) 0.17 to 0.28, no ringing moment. In the fire's layers, beside each piece below;
#   and a sixth, the crown (vfx-vat.js' crown of crystals shattering where an arrow lands: ice-crown, below).
#   With earshot's, 6 Dec 2026 ("ขอ เสียงตอน ชารจ กับ เสียงวงเวท ตอนปล่อยน้ำแข็ง5 อันด้วย ใช้ earshot ก็ได้"): the charge
#   heard as it grows (ice-grand) and the volley's rune circles (ice-circle): airy, clear, cold, nothing that rings.
# HER PARRY'S TAKES (ElevenLabs sound effects v3, 6 Dec 2026 by her clock; "Eleven lab", after the parry was first
#   made with earshot; she chose "บาเรียเวทอนิเมะ"; five sounds, four takes of each, its length left to the model: all
#   3 s but four). What each was asked for, and what was found in it:
#     pcast-1..4     "Dark magic circle charging up for one second, a low ominous hum swelling as energy is drawn
#                    inward, then a sharp fast magic bolt fired with a tight whoosh."   silent 0.2 to 0.35 s, a swell of
#                    0.2 to 0.55 s to its crest (0.45 / 0.81 / 0.92 / 0.93 s: the bolt), then two seconds dying away
#                    with notes ringing in it (5 to 10 kHz; glassiness 0.49 to 0.66); eight tenths under 200 Hz
#     praise-1..4    "Anime magic barrier appearing instantly, a very short soft airy shimmer and a light energy snap
#                    as hexagonal shield panels click into place. Clean and bright but not shrill, no glass, no chime"
#                    not very short: shimmers 2 to 3 s long that ring at 3 and 5 kHz (glassiness 0.47 to 0.73), bright
#     ptake-1..4     "Magic energy bolt striking an anime magic barrier, a punchy resonant energy thud with a short deep
#                    ring, then a quick crackle as the shield's panels crack and break apart."   the blow at 0.02 to
#                    0.09 s, a boom of 0.6 s over a rumble that runs on; and two or three seconds in, apart from it,
#                    the panels breaking (0.2 to 0.6 s of crackle). Nothing glassy (0.16 to 0.23)
#     pperfect-1..4  "Perfect parry on an anime magic barrier, a crisp clear resonant energy deflection ping over a deep
#                    bass punch, then a fast whoosh as the magic bolt is reflected away."   the 1st and 3rd have the
#                    ping (one clear note at 4.5 kHz, 0.5 and 2 s long: glassiness 0.70, 0.68: it is what was asked
#                    for); the 2nd and 4th a burst and a whoosh with no note
#     pstruck-1..4   "Dark magic bolt hitting a person, a dull heavy energy impact with a short dark sizzling fizz."
#                    nine tenths and more under 200 Hz: a phone gives almost nothing of them as they are
#   Every take is used. The pieces (parry-*, below) say how. The far burst of a bolt thrown back (parry-back) is still
#   earshot's.
# THE WATER'S TAKES (ElevenLabs sound effects v3, 7 Dec 2026: "เรามาทำเสียงเอฟเฟคน้ำรอกันดีกว่า", then "ใช้ eleven lab
#   นะ"; on her flow "Loria – เสียงสกิลธาตุน้ำ (vfx-gym)", 156 credits). Asked, she chose "น้ำอนิเมะ RPG" (sharp splashes,
#   a clear hit, a quick whoosh: the RPG attack sounds she had sent as the style she wants), for every water skill of the
#   gym ("ทั้งหมดเลย ที่จำเป็น"): the combo, 💦 ลำน้ำ, 🔱 ปาหอก, ↑ ฝนหอก; nothing shrill, no glass. Six sounds, four
#   takes of each (prompt influence 0.4). What each was asked for, and what was found in it:
#     watercast-1..4    1.0 s  "Anime RPG water magic attack, fast sharp water splash whoosh, punchy and crisp"
#                              1, 2, 4: the splash at once (its loudest at 0.02 / 0.01 / 0.10 s), gone by 0.4 s; 3: a
#                              whoosh rising from 0.03 s to its crest at 0.2 s, held to 0.35 s (seven tenths under 200 Hz)
#     waterhit-1..4     1.2 s  "Anime RPG water spell hit, punchy wet slap and splash burst, droplets spraying"
#                              2, 3, 4: the slap at once, splashes on to 0.5 s, droplets after; 1: silent for 0.05 s.
#                              More than half of each under 200 Hz (a phone gives little of it: the pieces lift the top)
#     watercharge-1..4  2.0 s  "Water magic charging up, swirling water gathering into a pressurized vortex, rising
#                              rushing water"   1 and 4: a swell to 0.8 / 0.9 s and gone by 1.15 s; 2: a swell to 0.8 s
#                              held to 1.8 s; 3: a slow rise, loudest at 1.7 s
#     waterburst-1..4   2.5 s  "Massive water spell explosion, huge splash bursting upward, heavy wave crash, spray
#                              raining down"   the blow at once, loud for 0.35 s, then a second of spray coming down
#     waterjet-1..4     3.0 s  "High-pressure magic water jet blasting, powerful steady rushing spray" (looping on)
#                              1: steady all through, and goes over into its own beginning; 2: quiet for a second, then
#                              steady; 3: a dip at 0.7 to 1.1 s; 4: rising to its loudest at 2.4 s, then falling
#     waterdrip-1..4    2.0 s  "Water dripping and trickling after a splash, small drops falling on wet ground, close-mic"
#                              a few drops, the loudest at 0.4 to 0.5 s, bright (four tenths over 3 kHz: held under 6 kHz)
#   None rings as glass: glassiness (NO GLASS, above) 0.16 to 0.29. In the fire's layers, beside each piece below; the
#   water's stream, its held charge and its rain as pieces of their own.
#
# THE ICE CHARGE'S TAKES (ElevenLabs sound effects v3, 8 Dec 2026, on her ice flow, 83 credits): once its circles
#   opened one at a time in an arch behind her (vfx-ice-sigil.js), she wanted new sounds for them and for the charge
#   ("น่าจะต้องทำเสียงใหม่ตอนเวทปรากฏ อะ กับเสียงชาร์จอะ"); asked, she chose "น้ำแข็งก่อตัวกรุบ" for each circle and
#   "ลมหนาวหมุน+น้ำแข็งลั่น" for the charge, four takes of each (prompt influence 0.4):
#     icearch-1..4   1.2 s  "Anime fantasy ice magic circle forming: a quick crisp crunch of ice crystallizing with a short
#                           cold whoosh, frost crackle, punchy and clean, no ringing, no chimes, no glass"
#                           each a crunch at once (0.02 to 0.035 s), its brightest at 0.15 to 0.20 s (the third's at 0.44),
#                           its body on to 0.5 to 0.7 s; more than half of each under 200 Hz; no ringing moment
#     icehold-1..4   5.0 s  "Ice magic charging up: freezing wind swirling and rising into a vortex, ice crystals forming
#                           and creaking under pressure, growing tension, anime RPG, no ringing, no chimes, no glass"
#                           each rising from about half a second (two silent at first), loudest at 2.2 to 2.6 s, gone by
#                           4 to 4.5 s; the creaks ring a little at moments (5 to 6 % in two, as the fire's burn)
#
# THE WATER BEAM'S TAKES (ElevenLabs sound effects v3, 8 Dec 2026, on her water flow, 92 credits): 💦 ลำน้ำ made a beam
#   as Dragon Ball's ("ตัวบีมให้เปลี่ยนน้ำ ทำให้ดูใหญ่ๆ อลังการ เหมือนดราก้อนบอล"); asked, she chose "เสียงใหม่
#   ElevenLabs" (a big charge hum and a roaring beam), four takes of each (prompt influence 0.4):
#     beamcharge-1..4  4.0 s  "Anime water energy charging between two hands: swirling water gathering into a glowing
#                             sphere, a deep rising power hum, building tension like a Kamehameha charge, no ringing, no
#                             chimes, no glass"   1: a hum rising from 0.8 s to its loudest at 2.2 s, gone by 3.3 (nine
#                             tenths under 200 Hz); 2: a swirl steady from the first moment to 3.2 s; 3: a bright swirl
#                             loud from 0.1 s, dying from 1.2 s; 4: a splash at once, then a swirl held 0.4 to 1.8 s
#     beamfire-1..4    3.0 s  "Anime water energy beam firing: a massive high-pressure torrent of water blasting forward
#                             with a deep roar, powerful and sustained, rushing water and rumble, no ringing, no chimes,
#                             no glass"   each a blast from 0.02 s, bright for its first half second, then a roar wholly
#                             under 200 Hz (a phone gives almost none of it: the jets' rushing water is laid over it) that
#                             stops at 1.5 to 1.9 s
#   None rings as glass: glassiness 0.18 to 0.22.

import sys, os, subprocess, shutil
import numpy as np
import soundfile as sf
from scipy import signal, ndimage

SR = 48000
CEILING = -1.5            # dB: no file's peak over this (an mp3 decoder overshoots a little)
MONO_RATE, STEREO_RATE = '64k', '96k'
SEED = 7
OUT = 'assets/audio/gym'


def L(src, db=0.0, at=None, peak=None, frm=0.0, secs=None, rate=1.0, hp=None, lp=None, fin=0.005, fout=0.04, rev=False, pre=None, tilt=None, pin=2.0, pout=2.0, even=None, pan=None, bend=None):
    return dict(src=src, db=db, at=at, peak=peak, frm=frm, secs=secs, rate=rate, hp=hp, lp=lp, fin=fin, fout=fout, rev=rev, pre=pre, tilt=tilt, pin=pin, pout=pout, even=even, pan=pan, bend=bend)


# ---- rocks. A stone landing is one of these knocks (earshot's: a heel on stone, four of them; a jump landed on
# concrete; something very heavy dropped on a hard floor), played lower the bigger the stone; its grit, a step on gravel
KNOCKS = ['step/stone', 'step/stone@1', 'step/stone@2', 'step/stone@3', 'land/concrete', 'heavy_drop/floor']
GRIT = ['step/gravel', 'step/gravel@1', 'step/gravel@2', 'step/gravel@3']
RINGS = {'land/concrete': 4000, 'heavy_drop/floor': 4000}     # what of a knock rings over so many Hz (a floor's, a
                                                              # dropped thing's): taken off, a stone does not ring


def scatter(r, n, t0, t1, db=0.0):
    """Rocks coming down: n of them landing between t0 and t1 s after they were thrown (the kit throws its chunks up
    at 6 to 16 m/s: they land 0.8 to 2.2 s on, evenly), each to one side, a knock where it lands and again where it
    bounces, a third as long in the air each time (the kit's chunks keep 0.34 of their speed), and grit after some."""
    out = []
    for i in range(n):
        t = t0 + (t1 - t0) * (i + r.random()) / n
        size = r.random()                                   # 0: a small one .. 1: a great one
        rate, lvl, pan = 1.15 - 0.55 * size, db - 8 + 8 * size - 4 * i / n, float(r.uniform(-0.85, 0.85))      # (the last a little less: farther off)
        air, tb = 0.34 * t, t
        for b in range(3):
            src = KNOCKS[int(r.integers(len(KNOCKS)))]
            out.append(L(src, lvl - 6.5 * b, peak=tb, pre=0.015, rate=rate * (1 + 0.06 * b) * float(r.uniform(0.95, 1.05)),
                         hp=170 + 60 * b, lp=RINGS.get(src), fout=0.12, pan=pan))
            tb += air
            air *= 0.34
            if air < 0.05:
                break
        if r.random() < 0.6:
            out.append(L(GRIT[int(r.integers(len(GRIT)))], lvl - 7, at=t + 0.015, rate=float(r.uniform(0.7, 1.0)), hp=700, fout=0.15, pan=pan))
    return out


def rocks(k, big):
    """The ground where a fireball lands (k: which take)."""
    r = np.random.default_rng(20261205 + k + (50 if big else 0))
    if not big:
        # a crack in the ground: rock cracking and crumbling (nine tenths of it is under 200 Hz: what a phone can give
        # of it lifted), a stone's knock on the blow, grit, and one bit thrown out and landing
        return [
            L('break/rock@%d' % k, 0, peak=0.015, pre=0.015, rate=1.1, secs=0.60, hp=200, tilt=(600, 9), fout=0.25),
            L(KNOCKS[k % 4], -4, peak=0.02, pre=0.015, rate=0.85, hp=200, fout=0.10),
            L(GRIT[k % 4], -8, at=0.07 + 0.04 * r.random(), rate=0.8, hp=700, fout=0.15),
            L(GRIT[(k + 1) % 4], -11, at=0.19 + 0.05 * r.random(), rate=0.9, hp=700, fout=0.15),
            L(KNOCKS[(k + 2) % 4], -12, peak=0.27 + 0.06 * r.random(), pre=0.015, rate=1.2, hp=300, fout=0.08),
        ]
    return [
        # the ground breaks under the blast: rock cracking and crumbling, twice, slowed to great slabs; two great
        # knocks; then it crumbles on and grit slides. (No plate breaking in it, nor anything that rings: heard as glass,
        # "เอา เสียง แก้วแตก ของ ท่าชาจ ไฟ ออก ค่ะ")
        L('break/rock@%d' % k, 0, peak=0.02, pre=0.02, rate=0.80, hp=120, tilt=(500, 9), fout=0.30),
        L('break/rock@%d' % (k + 2), -4, at=0.09, rate=0.65, hp=150, tilt=(500, 9), fout=0.40, pan=-0.4),
        L('heavy_drop/floor', -3, peak=0.02, pre=0.02, rate=0.60, hp=150, lp=RINGS['heavy_drop/floor']),
        L('land/concrete', -5, peak=0.07, pre=0.02, rate=0.70, hp=150, lp=RINGS['land/concrete'], pan=0.4),
        L('step/pebbles', -10, at=0.15, rate=0.55, hp=300, fin=0.03, fout=0.30, pan=0.3),
        L('step/pebbles', -12, at=0.45, rate=0.70, hp=300, fin=0.03, fout=0.30, pan=-0.5),
    ] + scatter(r, 16, 0.80, 2.25, db=-8)


# her ElevenLabs takes ('el:NAME' in a layer): how each one's file name ends, as she downloaded it
TAKES = {
    'cast-1': 'Magic fireball _2026-12-05T10-05-29', 'cast-2': 'Magic fireball _2026-12-05T10-05-33',
    'cast-3': 'Magic fireball _2026-12-05T10-05-40', 'cast-4': 'Magic fireball _2026-12-05T10-05-49',
    'hit-1': 'Small magic fir_2026-12-05T10-05-29', 'hit-2': 'Small magic fir_2026-12-05T10-05-37',
    'hit-3': 'Small magic fir_2026-12-05T10-05-40', 'hit-4': 'Small magic fir_2026-12-05T10-05-42',
    'charge-1': 'Fire magic char_2026-12-05T10-05-29', 'charge-2': 'Fire magic char_2026-12-05T10-05-31',
    'charge-3': 'Fire magic char_2026-12-05T10-05-38', 'charge-4': 'Fire magic char_2026-12-05T10-05-41',
    'boom-1': 'Huge magical fi_2026-12-05T10-05-29', 'boom-2': 'Huge magical fi_2026-12-05T10-05-41',
    'boom-3': 'Huge magical fi_2026-12-05T10-05-42', 'boom-4': 'Huge magical fi_2026-12-05T10-05-45',
    # the ultimate's meteors (12:05 the same day; three of the first were downloaded in the same second: her browser
    # told them apart with " (2)" and " (3)")
    'fall-1': 'Fiery meteor st_2026-12-05T12-05-19 (2)', 'fall-2': 'Fiery meteor st_2026-12-05T12-05-19 (3)',
    'fall-3': 'Fiery meteor st_2026-12-05T12-05-19', 'fall-4': 'Fiery meteor st_2026-12-05T12-05-26',
    'crash-1': 'Huge meteor sla_2026-12-05T12-05-19', 'crash-2': 'Huge meteor sla_2026-12-05T12-05-22',
    'crash-3': 'Huge meteor sla_2026-12-05T12-05-32', 'crash-4': 'Huge meteor sla_2026-12-05T12-05-41',
    'far-1': 'Distant meteor _2026-12-05T12-05-22', 'far-2': 'Distant meteor _2026-12-05T12-05-28',
    'far-3': 'Distant meteor _2026-12-05T12-05-35', 'far-4': 'Distant meteor _2026-12-05T12-05-46',
    'shower-1': 'Meteor shower r_2026-12-05T12-05-21', 'shower-2': 'Meteor shower r_2026-12-05T12-05-25',
    'shower-3': 'Meteor shower r_2026-12-05T12-05-29', 'shower-4': 'Meteor shower r_2026-12-05T12-05-30',
    # the ice's (16:08 the same day; two of the bursts were downloaded in the same second: " (2)" the second)
    'icecast-1': 'Ice magic arrow_2026-12-05T16-08-32', 'icecast-2': 'Ice magic arrow_2026-12-05T16-08-58',
    'icecast-3': 'Ice magic arrow_2026-12-05T16-08-59', 'icecast-4': 'Ice magic arrow_2026-12-05T16-09-02',
    'icehit-1': 'Small ice spell_2026-12-05T16-08-32', 'icehit-2': 'Small ice spell_2026-12-05T16-08-43',
    'icehit-3': 'Small ice spell_2026-12-05T16-08-46', 'icehit-4': 'Small ice spell_2026-12-05T16-08-47',
    'icecharge-1': 'Ice magic charg_2026-12-05T16-08-32', 'icecharge-2': 'Ice magic charg_2026-12-05T16-08-36',
    'icecharge-3': 'Ice magic charg_2026-12-05T16-08-43', 'icecharge-4': 'Ice magic charg_2026-12-05T16-08-44',
    # her parry's (21:09 the same day, her flow "Loria – เสียงปัดสด โล่เวท (vfx-gym)"; several downloaded in the same
    # second: " (2)" to " (4)")
    'pcast-1': 'Dark magic circ_2026-12-05T21-08-58 (2)', 'pcast-2': 'Dark magic circ_2026-12-05T21-08-58 (3)',
    'pcast-3': 'Dark magic circ_2026-12-05T21-08-58 (4)', 'pcast-4': 'Dark magic circ_2026-12-05T21-08-58',
    'praise-1': 'Anime magic bar_2026-12-05T21-09-03', 'praise-2': 'Anime magic bar_2026-12-05T21-09-04',
    'praise-3': 'Anime magic bar_2026-12-05T21-09-08', 'praise-4': 'Anime magic bar_2026-12-05T21-09-10',
    'ptake-1': 'Magic energy bo_2026-12-05T21-09-00 (2)', 'ptake-2': 'Magic energy bo_2026-12-05T21-09-00 (3)',
    'ptake-3': 'Magic energy bo_2026-12-05T21-09-00 (4)', 'ptake-4': 'Magic energy bo_2026-12-05T21-09-00',
    'pperfect-1': 'Perfect parry o_2026-12-05T21-09-03', 'pperfect-2': 'Perfect parry o_2026-12-05T21-09-06',
    'pperfect-3': 'Perfect parry o_2026-12-05T21-09-09 (2)', 'pperfect-4': 'Perfect parry o_2026-12-05T21-09-09',
    'pstruck-1': 'Dark magic bolt_2026-12-05T21-09-08', 'pstruck-2': 'Dark magic bolt_2026-12-05T21-09-14',
    'pstruck-3': 'Dark magic bolt_2026-12-05T21-09-15', 'pstruck-4': 'Dark magic bolt_2026-12-05T21-09-16',
    'iceburst-1': 'Massive ice eru_2026-12-05T16-08-33', 'iceburst-2': 'Massive ice eru_2026-12-05T16-08-50',
    'iceburst-3': 'Massive ice eru_2026-12-05T16-08-50 (2)', 'iceburst-4': 'Massive ice eru_2026-12-05T16-08-51',
    # the water's (7 Dec 2026, her flow "Loria – เสียงสกิลธาตุน้ำ (vfx-gym)"): fetched by Claude straight from the
    # flow, each file named NAME_<its generation id>.mp3 (the generation id is how the flow knows it)
    'watercast-1': 'kcbDx0PnguVgqxRFrjeH', 'watercast-2': 'Q3lVi8tSgkTHGx1nnaGY',
    'watercast-3': 'thOKsPkGjylNWqy1vTJY', 'watercast-4': 'WFKLYPa8xVLjWVhm2QZe',
    'waterhit-1': 'Gdt2yKjl6Cc7mglsR7YX', 'waterhit-2': 'S8HUdCMdclRce6369kEk',
    'waterhit-3': 'S5W2av3VV2qjpCVMLVsA', 'waterhit-4': 'WcQrd8zAMYhQ8kwXOxJ4',
    'watercharge-1': 'wm8uBZp63zYvoTAw9NA5', 'watercharge-2': 'LvILI47WiHMs4Y6BMv8y',
    'watercharge-3': 'VvM2ORKLNPEkO90cZSHh', 'watercharge-4': '9ZE1HYkbJfRcrPRq4SDc',
    'waterburst-1': '73wlzOMk9iPRjF1Y4OWk', 'waterburst-2': 'LnRoQ4VNTn3pPru5kNZ9',
    'waterburst-3': 'JYLYLv1dDw80q1qTdme6', 'waterburst-4': 'pTQKdoj0zRev4d40CgQt',
    'waterjet-1': 'PWM0HedBYLjytEYQjgBU', 'waterjet-2': 'lsOpo6FU553aE94qcuh7',
    'waterjet-3': 'GFlC5FE4IRsAbFNqQ6EL', 'waterjet-4': 'iLbT9sfnGPte3gX7nCaW',
    'waterdrip-1': 'e2ptgk9cD2dEpazc7k2J', 'waterdrip-2': 'GK9fPzhl3fz8f1rpB5fB',
    'waterdrip-3': '7Dv3AkvSwz2KprGePQvZ', 'waterdrip-4': 'zGAYIptkkw4kLNV0gwLZ',
    # the ice charge's own (8 Dec 2026, on her ice flow "Loria – เสียงสกิลธาตุน้ำแข็ง (vfx-gym)"): fetched the same way
    'icearch-1': '3T0VyPYb2rChp75TC6W2', 'icearch-2': 'QtHRb6G87THwUQ5QmSpB',
    'icearch-3': 'SyoOruCTEwBXO8eT0ZSG', 'icearch-4': 'P005S9rTXqF7rjN4M5yA',
    'icehold-1': '5IXILzis7Wj28f8nbYIY', 'icehold-2': '0qnA4jrP0UYhSKQ2P9na',
    'icehold-3': 'J2ZAA6bZs8dqUBmuZY9l', 'icehold-4': 'IF1aXxMjWAX6ZpKG511M',
    'beamcharge-1': '7rN962ZKWZ6U5igf1u3t', 'beamcharge-2': 'w8KSzBVVV6ndNtrRinX5',
    'beamcharge-3': 'YAkW7Ld2xJe2fWK2Lbu1', 'beamcharge-4': '1BC7OPgdMKnb1v5L930L',
    'beamfire-1': 'HwoaVpPW13VZ8wPHC62L', 'beamfire-2': 'nj1wlhJ5sVfDFhsWHfvJ',
    'beamfire-3': 'pZEIsLTqw9hfwQjFegTN', 'beamfire-4': 'KvDNzoaoXXVK0QuH9Zbi',
}

# name: top (s), loud (dB), stereo, its layers (hp: nothing kept under so many Hz, 45 if not said; cut: silent from there)
PIECES = {
    # ---------------------------------------------------------------- fire: her ElevenLabs takes, in five layers
    # ---- the cast's beat. A quick shot (and each of a volley's five): a take's crest where the orb leaves her hand,
    # no more of its flame after than a third of a second (the fireball's own sound carries on: fire-fly)
    'fire-shot-1': dict(top=0.24, loud=-17, stereo=False, layers=[
        L('el:cast-1', 0, peak=0.24, pre=0.24, secs=0.80, hp=70, tilt=(1500, 4), fin=0.03, fout=0.25),
    ]),
    'fire-shot-2': dict(top=0.24, loud=-17, stereo=False, layers=[
        L('el:cast-2', 0, peak=0.24, pre=0.24, secs=0.72, hp=70, tilt=(1500, 4), fin=0.03, fout=0.25),
    ]),
    # (the third bursts at once: before it, a part of its own flame backwards: drawn in, then out)
    'fire-shot-3': dict(top=0.24, loud=-17, stereo=False, layers=[
        L('el:cast-3', -8, at=0.00, frm=0.12, secs=0.17, rev=True, hp=200, tilt=(1500, 4), fin=0.10, fout=0.015),
        L('el:cast-3', 0, peak=0.24, pre=0.07, secs=0.50, hp=70, tilt=(1500, 4), fin=0.004, fout=0.25),
    ]),
    'fire-shot-4': dict(top=0.24, loud=-17, stereo=False, layers=[
        L('el:cast-4', 0, peak=0.24, pre=0.24, secs=0.66, hp=70, tilt=(1500, 4), fin=0.03, fout=0.25),
    ]),
    # the charged shot: it catches in her hand; a charge take's swell drawn out over the 0.96 s it gathers (slowed:
    # lower too, so lifted more), dying in the last tenth of a second, as the orb is seen to draw in before it goes;
    # the take's roar from where it leaves; a cast take slowed to a great one on that moment (the takes swell into
    # their roar: nothing in them leaves); sparks drawn in, over it all
    'fire-meteor-1': dict(top=0.96, loud=-15, stereo=True, layers=[
        L('el:cast-3', -11, at=0.00, frm=0.03, secs=0.30, hp=250, fin=0.004, fout=0.20),
        L('el:charge-3', -9, at=0.04, frm=0.08, secs=0.66, rate=0.72, hp=110, tilt=(900, 7), fin=0.25, fout=0.11),
        L('el:charge-3', 0, at=0.93, frm=0.71, secs=0.95, hp=85, tilt=(1000, 5), fin=0.03, fout=0.50, pin=1.0),
        L('el:cast-1', -1, peak=0.97, rate=0.80, hp=90, tilt=(1500, 3), fout=0.30),
        L('shine/sweep', -16, at=0.10, secs=0.86, hp=2500, fin=0.50, fout=0.05),
    ]),
    'fire-meteor-2': dict(top=0.96, loud=-15, stereo=True, layers=[
        L('el:cast-3', -11, at=0.00, frm=0.03, secs=0.30, rate=1.15, hp=250, fin=0.004, fout=0.20),
        L('el:charge-2', -3, at=0.06, frm=0.02, secs=0.58, rate=0.65, hp=110, tilt=(900, 7), fin=0.20, fout=0.10),
        L('el:charge-2', 0, at=0.93, frm=0.71, secs=0.95, hp=85, tilt=(1000, 5), fin=0.03, fout=0.50, pin=1.0),
        L('el:cast-4', -1, peak=0.97, rate=0.75, hp=90, tilt=(1500, 3), fout=0.30),
        L('shine/sweep', -16, at=0.10, secs=0.86, hp=2500, fin=0.50, fout=0.05),
    ]),
    # ---- the thing itself: the fireball in the air, from her hand until it lands (vfx-gym-sounds.js lets it die
    # there). The flame after a cast's crest run on into the flame after a hit's blow; it goes away from her, so it
    # falls as it goes
    'fire-fly-1': dict(top=0.0, loud=-21, stereo=False, layers=[
        L('el:cast-1', 0, at=0.00, frm=0.50, secs=0.38, hp=150, tilt=(1500, 4), fin=0.04, fout=0.14, pout=0.5),
        L('el:hit-1', -3, at=0.25, frm=0.36, secs=0.56, hp=150, tilt=(1500, 4), fin=0.13, fout=0.38, pin=0.5),
    ]),
    'fire-fly-2': dict(top=0.0, loud=-21, stereo=False, layers=[
        L('el:cast-4', 0, at=0.00, frm=0.42, secs=0.38, hp=150, tilt=(1500, 4), fin=0.04, fout=0.14, pout=0.5),
        L('el:hit-2', -3, at=0.25, frm=0.40, secs=0.50, hp=150, tilt=(1500, 4), fin=0.13, fout=0.36, pin=0.5),
    ]),
    # the meteor's: the take whose roar flutters, from its crest
    'fire-fly-big': dict(top=0.0, loud=-18, stereo=True, layers=[
        L('el:charge-4', 0, at=0.00, frm=0.27, secs=1.25, hp=80, tilt=(1000, 5), fin=0.03, fout=0.60),
    ]),
    # ---- the impact's beat. It lands: each hit take from its blow (they begin on it; the third after a rise, which
    # a blow told as it lands cannot have)
    'fire-hit-1': dict(top=0.01, loud=-15, stereo=False, layers=[
        L('el:hit-1', 0, at=0.00, secs=1.05, hp=60, tilt=(1500, 3), fin=0.002, fout=0.12),
    ]),
    'fire-hit-2': dict(top=0.01, loud=-15, stereo=False, layers=[
        L('el:hit-2', 0, at=0.00, secs=1.05, hp=60, tilt=(1500, 3), fin=0.002, fout=0.12),
    ]),
    'fire-hit-3': dict(top=0.01, loud=-15, stereo=False, layers=[
        L('el:hit-3', 0, peak=0.012, pre=0.012, secs=1.00, hp=60, tilt=(1500, 3), fin=0.003, fout=0.12),
    ]),
    'fire-hit-4': dict(top=0.01, loud=-15, stereo=False, layers=[
        L('el:hit-4', 0, at=0.00, secs=0.95, hp=60, tilt=(1500, 3), fin=0.002, fout=0.12),
    ]),
    # the meteor lands: a blast that lands at once, a hit take's crack on it, a swelling blast rolling behind
    'fire-blast-1': dict(top=0.01, loud=-12.5, stereo=True, layers=[
        L('el:boom-1', 0, at=0.00, hp=45, tilt=(1200, 3), fin=0.002, fout=0.30),
        L('el:hit-1', -6, at=0.00, secs=0.30, hp=500, fin=0.002, fout=0.20),
        L('el:boom-3', -8, at=0.06, frm=0.14, secs=2.20, lp=1800, fin=0.08, fout=1.20),
    ]),
    'fire-blast-2': dict(top=0.01, loud=-12.5, stereo=True, layers=[
        L('el:boom-4', 0, at=0.00, hp=45, tilt=(1200, 3), fin=0.002, fout=0.30),
        L('el:hit-4', -6, at=0.00, secs=0.30, hp=500, fin=0.002, fout=0.20),
        L('el:boom-2', -5, at=0.05, frm=0.08, secs=2.30, lp=2500, fin=0.10, fout=1.20),
    ]),
    # ---- its particles. Sparks as it leaves her hand: what a cast take has over 3 kHz at its crest, and a spark
    'fire-sparks-1': dict(top=0.03, loud=-25, stereo=False, hp=1500, layers=[
        L('el:cast-4', 0, peak=0.03, pre=0.03, secs=0.60, hp=3000, fout=0.20),
        L('sparkle/burst', -6, peak=0.04, pre=0.04, secs=0.45, hp=3500, fout=0.25),
    ]),
    'fire-sparks-2': dict(top=0.03, loud=-25, stereo=False, hp=1500, layers=[
        L('el:cast-1', 0, peak=0.03, pre=0.03, secs=0.75, hp=3000, fout=0.20),
        L('match/strike', -6, at=0.00, frm=0.05, secs=0.30, hp=2500, fout=0.20),
    ]),
    # embers after it lands: what a hit's tail has over 2.5 kHz (its crackle and sizzle), and a camp fire's crackle
    'fire-embers-1': dict(top=0.0, loud=-24, stereo=False, hp=1200, layers=[
        L('el:hit-4', -8, at=0.00, frm=0.22, secs=0.60, hp=2500, fin=0.03, fout=0.35),
        L('fire/camp', 0, at=0.02, frm=5.50, secs=0.90, hp=1800, fin=0.02, fout=0.55),
    ]),
    'fire-embers-2': dict(top=0.0, loud=-24, stereo=False, hp=1200, layers=[
        L('el:hit-3', -8, at=0.00, frm=0.32, secs=0.60, hp=2500, fin=0.03, fout=0.35),
        L('fire/camp', 0, at=0.02, frm=7.30, secs=0.90, hp=1800, fin=0.02, fout=0.55),
    ]),
    'fire-embers-3': dict(top=0.0, loud=-24, stereo=False, hp=1200, layers=[
        L('el:hit-2', -8, at=0.00, frm=0.40, secs=0.52, hp=2500, fin=0.03, fout=0.30),
        L('fire/camp', 0, at=0.02, frm=9.10, secs=0.90, hp=1800, fin=0.02, fout=0.55),
    ]),
    # a shower of them after the meteor: the blast's own, and a camp fire's crackling on either side. (Magic's
    # glitter was in it: it rings as glass does, and was heard as glass breaking, "เอา เสียง แก้วแตก ของ ท่าชาจ ไฟ
    # ออก ค่ะ")
    'fire-embers-big': dict(top=0.0, loud=-21, stereo=True, hp=1000, layers=[
        L('el:boom-1', -8, at=0.00, frm=0.25, secs=1.30, hp=3000, fin=0.05, fout=0.80),
        L('fire/camp', 0, at=0.05, frm=5.30, secs=2.60, hp=1200, fin=0.05, fout=1.60, pan=-0.35),
        L('fire/camp', -2, at=0.12, frm=12.40, secs=2.40, hp=1200, fin=0.05, fout=1.50, pan=0.35),
    ]),
    # ---- what is left burning. After a small one: two hits' flame slowed, low, and a little crackle
    'fire-smoulder': dict(top=0.0, loud=-27, stereo=False, hp=110, layers=[
        L('el:hit-2', 0, at=0.00, frm=0.36, secs=0.54, rate=0.60, hp=120, lp=5000, fin=0.20, fout=0.60),
        L('el:hit-1', -5, at=0.30, frm=0.36, secs=0.56, rate=0.50, hp=120, lp=4000, fin=0.45, fout=0.85),
        L('fire/camp', -8, at=0.10, frm=11.0, secs=1.50, hp=1500, fin=0.20, fout=1.00),
    ]),
    # after the meteor, where the ground burns: two blasts' tails slowed to a low roar, a large fire, its crackle,
    # dying over five seconds
    'fire-burn': dict(top=0.0, loud=-21, stereo=True, hp=70, layers=[
        L('el:boom-2', 0, at=0.00, frm=0.85, secs=1.50, rate=0.55, hp=70, lp=3000, fin=0.40, fout=1.90),
        L('el:boom-3', -5, at=0.90, frm=0.85, secs=1.50, rate=0.50, hp=70, lp=2500, fin=1.20, fout=2.20),
        L('fire/large', 5, at=0.20, frm=2.00, secs=4.30, rate=0.90, hp=100, lp=3500, fin=0.70, fout=3.80, pout=1.0, even=0.5),
        L('fire/camp', -4, at=0.30, frm=8.00, secs=4.60, hp=1200, fin=0.30, fout=3.20, pout=1.3),
    ]),
    # ---- and the ground it lands on (earshot's stone: rocks(), above)
    'fire-rocks-1': dict(top=0.01, loud=-22, stereo=False, hp=150, layers=rocks(1, False)),
    'fire-rocks-2': dict(top=0.01, loud=-22, stereo=False, hp=150, layers=rocks(2, False)),
    'fire-rocks-3': dict(top=0.01, loud=-22, stereo=False, hp=150, layers=rocks(3, False)),
    'fire-rocks-big-1': dict(top=0.01, loud=-18, stereo=True, hp=100, layers=rocks(1, True)),
    'fire-rocks-big-2': dict(top=0.01, loud=-18, stereo=True, hp=100, layers=rocks(2, True)),
    # ---------------------------------------------------------------- ice: her ElevenLabs takes, in the fire's layers
    # ("มา ทำ เสียง ให้ท่า น้ำแข็ง กัน ดี กว่า สั่ง eleven lab เอา", and with the sixteen takes: "จัดเต็ม มา เลยค่ะ". She
    # chose "น้ำแข็งเวท กรุบ คม": nothing that rings shrill nor as glass. Earshot's glass, wine glass, chimes and pane
    # were what these four pieces had been made of: none of it is left. THE ICE'S TAKES, in the header.)
    # ---- the cast's beat. A quick arrow (and each of a volley's five): a cast take's crest where it leaves her hand
    # (LEAVES.ice in vfx-gym.html: 0.20 s), what is over 1.5 kHz lifted: a crisp cut of cold air
    'ice-shot-1': dict(top=0.20, loud=-18, stereo=False, layers=[
        L('el:icecast-1', 0, peak=0.20, pre=0.20, secs=0.85, hp=80, tilt=(1500, 5), fin=0.03, fout=0.30),
    ]),
    'ice-shot-2': dict(top=0.20, loud=-18, stereo=False, layers=[
        L('el:icecast-2', 0, peak=0.20, pre=0.20, secs=0.85, hp=80, tilt=(1500, 5), fin=0.03, fout=0.30),
    ]),
    # (the dullest of the four, its highs 7 dB under its body at its crest: a hit take's crunch on its crest)
    'ice-shot-3': dict(top=0.20, loud=-18, stereo=False, layers=[
        L('el:icecast-3', 0, peak=0.20, pre=0.20, secs=0.85, hp=80, tilt=(1500, 5), fin=0.03, fout=0.30),
        L('el:icehit-4', -12, at=0.195, secs=0.12, hp=1500, fin=0.002, fout=0.08),
    ]),
    'ice-shot-4': dict(top=0.20, loud=-13.5, stereo=False, layers=[
        L('el:icecast-4', 0, peak=0.20, pre=0.20, secs=0.85, hp=150, tilt=(1500, 5), fin=0.03, fout=0.30),
    ]),
    # the volley's rune circles ("ขอ เสียงตอน ชารจ กับ เสียงวงเวท ตอนปล่อยน้ำแข็ง5 อันด้วย ใช้ earshot ก็ได้", 6 Dec 2026):
    # each of the five opens (vfx-ice-bolt.js: in 14 % of its 0.54 s, its arrow through it at 0.16 s, gone from 0.35
    # to 0.54 s), heard as she wants a magic circle: clear and light, a soft clear wind, never a chime ("วิ้ง"). A
    # breathy whoosh cresting as it opens (0.075 s; the piece begins as the circle appears), a bright breath of air
    # snapping into it, frost forming (snow, high), the circle's cold air while it spins, gone as it goes. Earshot's
    # (its chimes, its glitter, its magical shimmers ring: heal/glow 0.91, teleport/in 0.84, magic/cast 0.41 glassy;
    # none of those)
    'ice-circle-1': dict(top=0.0, loud=-22, stereo=False, hp=300, layers=[
        L('whoosh/airy', 0, peak=0.075, pre=0.06, hp=350, tilt=(2500, 4), fout=0.30),
        L('shine/air', -5, peak=0.08, pre=0.05, hp=1500, fout=0.05),
        L('step/powder', -10, at=0.06, frm=0.32, secs=0.30, hp=2500, fin=0.03, fout=0.20),
        L('wind/mountain', -9, at=0.10, frm=2.20, secs=0.42, hp=900, fin=0.08, fout=0.25),
    ]),
    'ice-circle-2': dict(top=0.0, loud=-22, stereo=False, hp=300, layers=[
        L('whoosh/airy', 0, peak=0.075, pre=0.06, rate=1.12, hp=350, tilt=(2500, 4), fout=0.30),
        L('shine/air', -5, peak=0.08, pre=0.05, rate=1.10, hp=1500, fout=0.05),
        L('step/powder', -10, at=0.06, frm=0.40, secs=0.30, hp=2500, fin=0.03, fout=0.20),
        L('wind/mountain', -9, at=0.10, frm=2.60, secs=0.42, hp=900, fin=0.08, fout=0.25),
    ]),
    'ice-circle-3': dict(top=0.0, loud=-22, stereo=False, hp=300, layers=[
        L('whoosh/airy', 0, peak=0.075, pre=0.06, rate=0.92, hp=350, tilt=(2500, 4), fout=0.30),
        L('shine/air', -5, peak=0.08, pre=0.05, rate=0.95, hp=1500, fout=0.05),
        L('el:icecharge-3', -10, at=0.07, frm=0.40, secs=0.25, hp=2500, fin=0.005, fout=0.15),
        L('wind/mountain', -9, at=0.10, frm=1.80, secs=0.42, hp=900, fin=0.08, fout=0.25),
    ]),
    # the charged spear (LEAVES.ice: 0.90 s). Its two rune circles open (in 0.18 s, turning against each other: a
    # breathy whoosh slowed on either side, a bright breath, frost forming); then the gathering, heard as it grows
    # ("ขอ เสียงตอน ชารจ": the take's rise alone was 15 to 20 dB under the spear's going, as a phone gives it: nothing
    # heard): a clear airy breath rising, a rush of air rising to a cut, cold wind rising, ice cracking as it freezes,
    # her take's rise and crackle; the air sucked in to a cut (0.873 s) as the circles are seen to draw in; then as it
    # leaves, the snap of ice (a hit take's crunch, lower), a cast take slowed to a great one, and the charge take's own
    # loudest part with its crack: the roar as it goes. (Her takes rise into their loudest part and stop: nothing in
    # them leaves, as the fire's did not.) 6 Dec 2026: earshot's circles, breath, rush, wind, crack and suck added
    'ice-grand-1': dict(top=0.90, loud=-17.4, stereo=True, layers=[
        L('whoosh/airy', -9, peak=0.16, pre=0.12, rate=0.78, hp=250, tilt=(2500, 4), pan=-0.3, fout=0.35),
        L('whoosh/airy', -11, peak=0.19, pre=0.12, rate=0.70, hp=250, tilt=(2500, 4), pan=0.3, fout=0.35),
        L('shine/air', -13, peak=0.17, pre=0.10, rate=0.85, hp=1500, fout=0.05),
        L('step/powder', -16, at=0.12, frm=0.30, secs=0.40, hp=2500, fin=0.04, fout=0.25),
        L('rise/breath', -7, at=0.195, frm=0.82, secs=0.68, hp=1200, fin=0.15, fout=0.010),
        L('rise/air', -8, at=0.155, frm=1.75, secs=0.72, hp=350, tilt=(2000, 3), fin=0.20, fout=0.010),
        L('wind/mountain', -9, at=0.16, frm=1.00, secs=0.71, hp=600, even=0.3, fin=0.08, fout=0.020),
        L('ice/crack', -9, at=0.32, frm=0.10, secs=0.55, rate=1.15, hp=1500, fin=0.02, fout=0.10),
        L('el:icecharge-2', -3, at=0.00, frm=0.42, secs=0.86, hp=110, tilt=(900, 5), fin=0.20, fout=0.07),
        L('el:icecharge-3', -10, at=0.12, frm=0.38, secs=0.50, hp=2500, fin=0.05, fout=0.10),
        L('suck/in', -6, peak=0.873, pre=0.30, hp=300, fout=0.004),
        L('el:icehit-4', -5, at=0.895, secs=0.22, rate=0.85, hp=300, tilt=(1500, 3), fin=0.002, fout=0.15),
        L('el:icecast-2', -1, peak=0.92, rate=0.78, hp=90, tilt=(1500, 4), fout=0.30),
        L('el:icecharge-2', 0, at=0.90, frm=1.33, secs=0.30, hp=90, tilt=(1000, 4), fin=0.004, fout=0.22),
    ]),
    'ice-grand-2': dict(top=0.90, loud=-16, stereo=True, layers=[
        L('whoosh/airy', -9, peak=0.16, pre=0.12, rate=0.74, hp=250, tilt=(2500, 4), pan=0.3, fout=0.35),
        L('whoosh/airy', -11, peak=0.20, pre=0.12, rate=0.82, hp=250, tilt=(2500, 4), pan=-0.3, fout=0.35),
        L('shine/air', -13, peak=0.17, pre=0.10, rate=0.80, hp=1500, fout=0.05),
        L('step/powder', -16, at=0.12, frm=0.40, secs=0.40, hp=2500, fin=0.04, fout=0.25),
        L('rise/breath', -8.5, at=0.174, frm=0.82, secs=0.68, rate=0.97, hp=1200, fin=0.15, fout=0.010),
        L('rise/air', -9.5, at=0.155, frm=1.75, secs=0.72, hp=350, tilt=(2000, 3), fin=0.20, fout=0.010),
        L('wind/mountain', -10.5, at=0.16, frm=1.20, secs=0.71, hp=600, even=0.3, fin=0.08, fout=0.020),
        L('ice/crack', -13, at=0.30, frm=0.62, secs=0.55, rate=1.1, hp=1500, fin=0.02, fout=0.10),
        L('el:icecharge-4', -8, at=0.00, frm=0.40, secs=0.86, hp=110, tilt=(900, 5), fin=0.20, fout=0.07),
        L('el:icecharge-1', -14, at=0.10, frm=0.40, secs=0.60, hp=2800, fin=0.05, fout=0.12),
        L('suck/in', -7.5, peak=0.873, pre=0.30, hp=300, fout=0.004),
        L('el:icehit-3', -5, at=0.895, secs=0.22, rate=0.85, hp=300, tilt=(1500, 3), fin=0.002, fout=0.15),
        L('el:icecast-4', -1, peak=0.92, rate=0.78, hp=90, tilt=(1500, 4), fout=0.30),
        L('el:icecharge-1', 0, at=0.90, frm=1.44, secs=0.32, hp=90, tilt=(1000, 4), fin=0.004, fout=0.24),
    ]),
    # ---- the thing itself: the arrow in the air, from her hand until it lands (vfx-gym-sounds.js lets it die there):
    # the cold air after a cast's crest run on into a charge take's frosty hiss, made steady (`even`)
    'ice-fly-1': dict(top=0.0, loud=-21, stereo=False, layers=[
        L('el:icecast-1', 0, at=0.00, frm=0.30, secs=0.40, hp=200, tilt=(1500, 4), fin=0.03, fout=0.16, pout=0.5),
        L('el:icecharge-2', -2, at=0.22, frm=0.45, secs=0.75, hp=300, tilt=(1500, 3), even=0.2, fin=0.16, fout=0.40, pin=0.5),
    ]),
    'ice-fly-2': dict(top=0.0, loud=-21, stereo=False, layers=[
        L('el:icecast-4', 0, at=0.00, frm=0.34, secs=0.40, hp=200, tilt=(1500, 4), fin=0.03, fout=0.16, pout=0.5),
        L('el:icecharge-4', -2, at=0.22, frm=0.40, secs=0.75, hp=300, tilt=(1500, 3), even=0.2, fin=0.16, fout=0.40, pin=0.5),
    ]),
    # the spear's: two charge takes' loud parts, slowed, before their cracks (a crack in the air would be heard as a
    # blow): a cold roar
    'ice-fly-big': dict(top=0.0, loud=-18, stereo=True, layers=[
        L('el:icecharge-4', 0, at=0.00, frm=0.95, secs=0.37, rate=0.85, hp=120, tilt=(1000, 4), fin=0.02, fout=0.12, pout=0.5),
        L('el:icecharge-1', 0, at=0.33, frm=1.05, secs=0.40, rate=0.85, hp=120, tilt=(1000, 4), fin=0.12, fout=0.35, pin=0.5),
    ]),
    # ---- the impact's beat. It lands: each hit take from its blow (the first two from the crack that begins it: a
    # crack, then the crunch of the ice breaking a tenth of a second on)
    'ice-hit-1': dict(top=0.01, loud=-14, stereo=False, layers=[
        L('el:icehit-1', 0, at=0.00, frm=0.066, secs=1.05, hp=60, tilt=(1500, 3), fin=0.002, fout=0.15),
    ]),
    'ice-hit-2': dict(top=0.01, loud=-13.8, stereo=False, layers=[
        L('el:icehit-2', 0, at=0.00, frm=0.100, secs=1.05, hp=60, tilt=(1500, 3), fin=0.002, fout=0.15),
    ]),
    'ice-hit-3': dict(top=0.01, loud=-15.7, stereo=False, layers=[
        L('el:icehit-3', 0, at=0.00, secs=1.05, hp=60, tilt=(1500, 3), fin=0.002, fout=0.15),
    ]),
    'ice-hit-4': dict(top=0.01, loud=-14.1, stereo=False, layers=[
        L('el:icehit-4', 0, at=0.00, secs=1.05, hp=60, tilt=(1500, 3), fin=0.002, fout=0.15),
    ]),
    # the spear lands and the ground erupts in ice: each burst take from where its eruption begins (the cracks that
    # come before it in the takes are the crowns' shattering, below), a hit take's crunch lower on the blow
    'ice-burst-1': dict(top=0.01, loud=-10.5, stereo=True, hp=90, layers=[
        L('el:iceburst-1', 0, at=0.00, frm=0.672, secs=1.60, hp=50, tilt=(1500, 4), fin=0.002, fout=0.50),
        L('el:icehit-3', -5, at=0.00, secs=0.30, rate=0.75, hp=150, tilt=(1500, 3), fin=0.002, fout=0.20),
    ]),
    'ice-burst-2': dict(top=0.01, loud=-10, stereo=True, hp=90, layers=[
        L('el:iceburst-2', 0, at=0.00, frm=0.470, secs=1.60, hp=50, tilt=(1500, 4), fin=0.002, fout=0.50),
        L('el:icehit-4', -5, at=0.00, secs=0.30, rate=0.75, hp=150, tilt=(1500, 3), fin=0.002, fout=0.20),
    ]),
    'ice-burst-3': dict(top=0.01, loud=-12.3, stereo=True, hp=90, layers=[
        L('el:iceburst-3', 0, at=0.00, frm=0.325, secs=1.60, hp=50, tilt=(1500, 4), fin=0.002, fout=0.50),
        L('el:icehit-3', -5, at=0.00, secs=0.30, rate=0.70, hp=150, tilt=(1500, 3), fin=0.002, fout=0.20),
    ]),
    'ice-burst-4': dict(top=0.01, loud=-11.8, stereo=True, hp=90, layers=[
        L('el:iceburst-4', 0, at=0.00, frm=0.850, secs=1.50, hp=50, tilt=(1500, 4), fin=0.002, fout=0.50),
        L('el:icehit-4', -5, at=0.00, secs=0.30, rate=0.80, hp=150, tilt=(1500, 3), fin=0.002, fout=0.20),
    ]),
    # ---- its particles. Frost spat as it leaves her hand: what a cast take has over 3 kHz at its crest, and a charge
    # take's crackle
    'ice-frost-1': dict(top=0.03, loud=-25, stereo=False, hp=1500, layers=[
        L('el:icecast-1', 0, peak=0.03, pre=0.03, secs=0.70, hp=3000, fout=0.30),
        L('el:icecharge-3', -5, at=0.02, frm=0.40, secs=0.48, hp=2500, fin=0.005, fout=0.25),
    ]),
    'ice-frost-2': dict(top=0.03, loud=-25, stereo=False, hp=1500, layers=[
        L('el:icecast-4', 0, peak=0.03, pre=0.03, secs=0.70, hp=3000, fout=0.30),
        L('el:icecharge-1', -6, at=0.02, frm=0.45, secs=0.50, hp=3000, fin=0.005, fout=0.25),
    ]),
    # the frost crackling over the ground a moment after it lands (the frozen pool spreading): what the hits' tails
    # have over 2.5 kHz, 30 dB under their blows in the takes, lifted out
    'ice-crackle-1': dict(top=0.0, loud=-24, stereo=False, hp=1200, layers=[
        L('el:icehit-1', 0, at=0.00, frm=0.24, secs=0.85, hp=2500, fin=0.02, fout=0.40),
    ]),
    'ice-crackle-2': dict(top=0.0, loud=-24, stereo=False, hp=1200, layers=[
        L('el:icehit-2', 0, at=0.00, frm=0.26, secs=0.85, hp=2500, fin=0.02, fout=0.40),
    ]),
    'ice-crackle-3': dict(top=0.0, loud=-24, stereo=False, hp=1200, layers=[
        L('el:icehit-3', 0, at=0.00, frm=0.20, secs=0.80, hp=2500, fin=0.02, fout=0.40),
        L('el:icehit-4', -4, at=0.15, frm=0.25, secs=0.75, hp=2500, fin=0.02, fout=0.40),
    ]),
    # the spear's: the bursts' tails over 2.5 kHz with the cracks in them, on either side
    'ice-crackle-big': dict(top=0.0, loud=-21, stereo=True, hp=1000, layers=[
        L('el:iceburst-2', 0, at=0.00, frm=0.75, secs=1.40, hp=2500, pan=-0.5, fin=0.03, fout=0.60),
        L('el:iceburst-3', -1, at=0.05, frm=0.62, secs=1.40, hp=2500, pan=0.5, fin=0.03, fout=0.60),
        L('el:iceburst-4', -4, at=0.40, frm=1.20, secs=1.00, hp=2500, pan=0.0, fin=0.05, fout=0.50),
    ]),
    # ---- what is left: the cold. After a small one: the charge takes' quiet beginnings slowed, made steady, high: a
    # soft hiss of cold air over the frozen pool, two seconds
    'ice-chill': dict(top=0.0, loud=-28.5, stereo=False, hp=300, layers=[
        L('el:icecharge-4', 0, at=0.00, frm=0.30, secs=0.70, rate=0.80, hp=400, even=0.3, fin=0.25, fout=0.25, pout=0.5),
        L('el:icecharge-2', -2, at=0.70, frm=0.30, secs=0.90, rate=0.75, hp=400, even=0.3, fin=0.25, fout=0.80, pin=0.5),
    ]),
    # after the spear: the frozen ground settling for five seconds: three charge takes slowed to half and a little
    # more (their crackle becomes a creak, their hiss a cold wind), a crackle now and then on either side
    'ice-freeze': dict(top=0.0, loud=-22.5, stereo=True, hp=150, layers=[
        L('el:icecharge-2', 0, at=0.00, frm=0.30, secs=1.20, rate=0.60, hp=180, even=0.5, fin=0.30, fout=0.40, pout=0.5),
        L('el:icecharge-4', -1, at=1.60, frm=0.30, secs=1.20, rate=0.55, hp=180, even=0.5, fin=0.40, fout=0.50, pin=0.5, pout=0.5),
        L('el:icecharge-1', -2, at=3.30, frm=0.25, secs=1.00, rate=0.55, hp=180, even=0.5, fin=0.40, fout=1.40, pin=0.5),
        L('el:icecharge-3', -8, at=0.50, frm=0.38, secs=0.50, rate=0.80, hp=1500, pan=-0.6, fin=0.01, fout=0.30),
        L('el:icecharge-3', -10, at=2.20, frm=0.55, secs=0.35, rate=0.70, hp=1500, pan=0.6, fin=0.01, fout=0.25),
    ]),
    # ---- the crown. Where an ice arrow lands a crown of crystals grows (vfx-vat.js' iceShatter, when the 🧊 VAT
    # chip is on: vfx-gym-sounds.js is told), stands, trembles and shatters: what is seen is heard. Its numbers (the
    # bake's, tools/make-vat-assets.mjs): its pieces shatter at frames 43 to 47 of 96, of 2.05 s (a small one) or
    # 2.55 s (the spear's); the impact's hit-stop holds it 0.014 s (small) or 0.068 s (the spear's): shattering 0.94 to
    # 1.03 s after the blow, or 1.22 to 1.33 s. Before it the strain: a charge take's rise, high, in the 0.2 s it is
    # seen to tremble and brighten. Then a crack as the small inner shards go, and the crown's own crack: cracks that
    # come before the eruption in the burst takes (none of the hit takes, which are the blows). Then its shards'
    # crackle. The piece begins at the blow (its top), silent until the strain.
    'ice-crown-1': dict(top=0.01, loud=-21, stereo=False, hp=150, layers=[
        L('el:icecharge-2', -9, at=0.74, frm=1.08, secs=0.22, hp=700, fin=0.18, fout=0.015),
        L('el:iceburst-2', -3, peak=0.95, pre=0.008, frm=0.33, secs=0.07, hp=250, fout=0.05),
        L('el:iceburst-1', 0, peak=0.995, pre=0.008, frm=0.60, secs=0.12, hp=200, fout=0.08),
        L('el:icehit-3', -9, at=1.01, frm=0.20, secs=0.55, hp=2500, fout=0.30),
    ]),
    'ice-crown-2': dict(top=0.01, loud=-21, stereo=False, hp=150, layers=[
        L('el:icecharge-4', -9, at=0.74, frm=1.10, secs=0.22, hp=700, fin=0.18, fout=0.015),
        L('el:iceburst-3', -3, peak=0.95, pre=0.008, frm=0.27, secs=0.05, hp=250, fout=0.035),
        L('el:iceburst-1', 0, peak=0.995, pre=0.008, frm=0.672, secs=0.10, hp=200, fout=0.07),
        L('el:icehit-4', -9, at=1.01, frm=0.25, secs=0.55, hp=2500, fout=0.30),
    ]),
    'ice-crown-3': dict(top=0.01, loud=-21, stereo=False, hp=150, layers=[
        L('el:icecharge-1', -9, at=0.74, frm=1.20, secs=0.22, hp=700, fin=0.18, fout=0.015),
        L('el:iceburst-4', -3, peak=0.95, pre=0.008, frm=0.55, secs=0.07, hp=250, fout=0.05),
        L('el:iceburst-2', 0, peak=0.995, pre=0.008, frm=0.975, secs=0.12, hp=200, fout=0.08),
        L('el:icehit-2', -9, at=1.01, frm=0.30, secs=0.55, hp=2500, fout=0.30),
    ]),
    # the spear's crown, greater: its strain longer, its own break a hit take's crack and crunch slowed to a great
    # one (not the bursts again, heard a second before), a crack on either side, the bursts' tails as its shards
    'ice-crown-big-1': dict(top=0.01, loud=-18, stereo=True, hp=100, layers=[
        L('el:icecharge-4', -8, at=0.98, frm=1.05, secs=0.27, rate=0.9, hp=400, fin=0.22, fout=0.015),
        L('el:iceburst-3', -4, peak=1.23, pre=0.008, frm=0.27, secs=0.05, rate=0.9, hp=200, pan=-0.3, fout=0.04),
        L('el:icehit-1', 0, at=1.285, frm=0.066, secs=0.60, rate=0.72, hp=100, tilt=(1500, 3), fin=0.002, fout=0.30),
        L('el:iceburst-1', -5, peak=1.33, pre=0.008, frm=0.60, secs=0.10, hp=200, pan=0.4, fout=0.06),
        L('el:iceburst-4', -8, at=1.36, frm=1.25, secs=0.90, hp=2500, fout=0.50),
    ]),
    'ice-crown-big-2': dict(top=0.01, loud=-18, stereo=True, hp=100, layers=[
        L('el:icecharge-2', -8, at=0.98, frm=1.05, secs=0.27, rate=0.9, hp=400, fin=0.22, fout=0.015),
        L('el:iceburst-4', -4, peak=1.23, pre=0.008, frm=0.55, secs=0.07, rate=0.9, hp=200, pan=0.3, fout=0.05),
        L('el:icehit-2', 0, at=1.285, frm=0.100, secs=0.60, rate=0.68, hp=100, tilt=(1500, 3), fin=0.002, fout=0.30),
        L('el:iceburst-4', -5, peak=1.33, pre=0.008, frm=0.705, secs=0.09, hp=200, pan=-0.4, fout=0.06),
        L('el:iceburst-1', -8, at=1.36, frm=0.95, secs=0.90, hp=2500, fout=0.50),
    ]),
    # ---- the ice charge's arch (8 Dec 2026, "น้ำแข็งก่อตัวกรุบ": THE ICE CHARGE'S TAKES, above): each circle as it
    # forms. Its crunch as the circle begins to swing round, its brightest crunch on `top` (the page lays that on the
    # moment the circle locks, 0.2 s on), cut short (the next opens 0.18 to 0.26 s later); what is under 150 Hz gone,
    # what is over 1.5 kHz lifted. The volley's circles keep ice-circle
    'ice-arch-1': dict(top=0.18, loud=-22, stereo=False, layers=[
        L('el:icearch-1', 0, at=0.0, frm=0.0, secs=0.46, hp=150, tilt=(1500, 4), fin=0.003, fout=0.16),
    ]),
    'ice-arch-2': dict(top=0.15, loud=-22, stereo=False, layers=[
        L('el:icearch-2', 0, at=0.0, frm=0.0, secs=0.42, hp=150, tilt=(1500, 4), fin=0.003, fout=0.14),
    ]),
    # (the third's brightest crunch comes late, at 0.44 s: from just before its second crunch)
    'ice-arch-3': dict(top=0.22, loud=-22, stereo=False, layers=[
        L('el:icearch-3', 0, at=0.0, frm=0.22, secs=0.46, hp=150, tilt=(1500, 4), fin=0.02, fout=0.16),
    ]),
    'ice-arch-4': dict(top=0.20, loud=-22, stereo=False, layers=[
        L('el:icearch-4', 0, at=0.0, frm=0.0, secs=0.46, hp=150, tilt=(1500, 4), fin=0.003, fout=0.16),
    ]),
    # ---- the ice charge held (heard.held('ice'), in place of the game's charge hum): a cold wind swirling up and ice
    # creaking as it forms, heard from the moment she takes it (each take's quiet first second cut away, a quieter steady
    # wind under its start), near its full as the arch is whole (1.2 s), then held as long as she holds (4.5 s at most:
    # 5 s of it) by the takes' loudest parts one over the next, each made steady; faded where she lets go
    'ice-hold-1': dict(top=0.0, loud=-19, stereo=True, layers=[
        L('el:icehold-3', -9, at=0.00, frm=1.90, secs=1.2, even=0.5, hp=150, lp=4000, fin=0.05, fout=0.6),
        L('el:icehold-3', 0, at=0.00, frm=0.90, secs=1.4, hp=100, tilt=(1500, 3), fin=0.06, fout=0.35, pout=0.5),
        L('el:icehold-3', -2, at=1.00, frm=1.30, secs=1.8, even=0.4, hp=100, tilt=(1500, 3), fin=0.4, pin=0.5, fout=0.5, pout=0.5, pan=-0.2),
        L('el:icehold-4', -2, at=2.30, frm=1.80, secs=0.9, even=0.4, hp=100, tilt=(1500, 3), fin=0.4, pin=0.5, fout=0.4, pout=0.5, pan=0.25),
        L('el:icehold-3', -2, at=2.90, frm=1.20, secs=1.8, rate=0.92, even=0.4, hp=100, tilt=(1500, 3), fin=0.4, pin=0.5, fout=0.5, pout=0.5, pan=-0.15),
        L('el:icehold-1', -4, at=3.90, frm=1.70, secs=0.9, even=0.4, hp=100, tilt=(1500, 3), fin=0.4, pin=0.5, fout=0.6, pan=0.25),
    ]),
    'ice-hold-2': dict(top=0.0, loud=-19, stereo=True, layers=[
        L('el:icehold-4', -9, at=0.00, frm=1.80, secs=1.0, even=0.5, hp=150, lp=4000, fin=0.05, fout=0.5),
        L('el:icehold-4', 0, at=0.00, frm=1.20, secs=1.3, hp=100, tilt=(1500, 3), fin=0.06, fout=0.35, pout=0.5),
        L('el:icehold-3', -2, at=0.90, frm=1.00, secs=2.0, even=0.4, hp=100, tilt=(1500, 3), fin=0.4, pin=0.5, fout=0.5, pout=0.5, pan=0.2),
        L('el:icehold-1', -2, at=2.40, frm=1.60, secs=1.0, even=0.4, hp=100, tilt=(1500, 3), fin=0.4, pin=0.5, fout=0.4, pout=0.5, pan=-0.25),
        L('el:icehold-3', -2, at=3.00, frm=1.30, secs=1.7, rate=0.95, even=0.4, hp=100, tilt=(1500, 3), fin=0.4, pin=0.5, fout=0.6, pan=0.15),
        L('el:icehold-2', -5, at=3.50, frm=2.00, secs=0.6, even=0.3, hp=100, tilt=(1500, 3), fin=0.2, fout=0.3, pan=-0.3),
    ]),
    # ---------------------------------------------------------------- water: her ElevenLabs takes, in five layers
    # (7 Dec 2026, "น้ำอนิเมะ RPG": THE WATER'S TAKES, above. Until then the water had the cast's and the blow's beats
    # only, made with earshot.) A take's low end is mostly under 200 Hz: what is over 1.5 kHz is lifted (tilt), as the
    # fire's are, so that a phone gives the splash and not a thud.
    # ---- the cast's beat. The combo's casts and a quick throw: the splash at the moment it leaves her hand. Three of
    # the takes burst at once: before them a part of themselves backwards, the water drawn in, then out
    'water-shot-1': dict(top=0.20, loud=-17, stereo=False, layers=[
        L('el:watercast-1', -9, at=0.03, frm=0.02, secs=0.16, rev=True, hp=300, tilt=(1500, 3), fin=0.10, fout=0.015),
        L('el:watercast-1', 0, peak=0.20, pre=0.02, secs=0.70, hp=70, tilt=(1500, 3), fin=0.004, fout=0.28),
    ]),
    'water-shot-2': dict(top=0.20, loud=-17, stereo=False, layers=[
        L('el:watercast-2', -9, at=0.03, frm=0.03, secs=0.16, rev=True, hp=300, tilt=(1500, 3), fin=0.10, fout=0.015),
        L('el:watercast-2', 0, peak=0.20, pre=0.02, secs=0.70, hp=70, tilt=(1500, 3), fin=0.004, fout=0.28),
    ]),
    # (the third rises to its own crest: as it is)
    'water-shot-3': dict(top=0.20, loud=-17, stereo=False, layers=[
        L('el:watercast-3', 0, peak=0.20, pre=0.20, secs=0.75, hp=90, tilt=(1500, 4), fin=0.03, fout=0.28),
    ]),
    'water-shot-4': dict(top=0.20, loud=-17, stereo=False, layers=[
        L('el:watercast-4', -9, at=0.04, frm=0.02, secs=0.14, rev=True, hp=300, tilt=(1500, 3), fin=0.08, fout=0.015),
        L('el:watercast-4', 0, peak=0.20, pre=0.06, secs=0.70, hp=70, tilt=(1500, 3), fin=0.004, fout=0.28),
    ]),
    # the charged throw (🔱 ปาหอก let go, and the lance hurled up for ↑ ฝนหอก): a jet's rush rising into it, a cast
    # take slowed to a great one on the moment it leaves her hand, a second's splash and a hit's slap thrown wide
    'water-lance-1': dict(top=0.30, loud=-15, stereo=True, layers=[
        L('el:waterjet-4', -9, at=0.00, frm=1.95, secs=0.32, hp=250, fin=0.18, fout=0.02),
        L('el:watercast-3', 0, peak=0.30, pre=0.20, secs=0.90, rate=0.82, hp=70, tilt=(1500, 4), fin=0.02, fout=0.35),
        L('el:watercast-1', -4, peak=0.30, pre=0.01, secs=0.50, hp=150, tilt=(1500, 3), pan=-0.25, fout=0.25),
        L('el:waterhit-3', -8, peak=0.32, pre=0.01, secs=0.40, hp=200, pan=0.3, fout=0.25),
    ]),
    'water-lance-2': dict(top=0.30, loud=-15, stereo=True, layers=[
        L('el:waterjet-4', -9, at=0.00, frm=2.05, secs=0.30, hp=250, fin=0.16, fout=0.02),
        L('el:watercast-4', 0, peak=0.30, pre=0.08, secs=0.90, rate=0.80, hp=70, tilt=(1500, 4), fin=0.004, fout=0.35),
        L('el:watercast-2', -4, peak=0.30, pre=0.01, secs=0.50, hp=150, tilt=(1500, 3), pan=0.25, fout=0.25),
        L('el:waterhit-4', -8, peak=0.32, pre=0.01, secs=0.40, hp=200, pan=-0.3, fout=0.25),
    ]),
    # the water gathering while a lance (or the rain's) is held (heard.held): a charge take's swell, slowed, full in
    # about a second, then the vortex turning on under it for as long as she holds (4.9 s of it: the longest hold is
    # 4.5 s); faded where she lets go or gives it up
    'water-charge': dict(top=0.00, loud=-19, stereo=True, layers=[
        L('el:watercharge-2', 0, at=0.00, frm=0.10, secs=1.95, rate=0.85, hp=90, tilt=(1500, 3), fin=0.08, fout=0.30),
        L('el:waterjet-1', -7, at=0.70, secs=3.0, rate=0.72, hp=120, lp=3000, fin=0.50, fout=0.80, even=1.0),
        L('el:watercharge-3', -5, at=1.60, frm=0.90, secs=1.00, hp=150, pan=-0.3, fin=0.40, fout=0.50),
        L('el:watercharge-4', -6, at=2.70, frm=0.30, secs=0.90, hp=150, pan=0.3, fin=0.30, fout=0.50),
    ]),
    # ---- the impact's beat. A cast lands: the slap and its splashes (the first take's 0.05 s of silence cut away)
    'water-hit-1': dict(top=0.02, loud=-15, stereo=False, layers=[
        L('el:waterhit-1', 0, at=0.00, frm=0.04, secs=0.95, hp=70, tilt=(1500, 4), fin=0.003, fout=0.40),
    ]),
    'water-hit-2': dict(top=0.01, loud=-15, stereo=False, layers=[
        L('el:waterhit-2', 0, at=0.00, secs=0.95, hp=70, tilt=(1500, 4), fin=0.002, fout=0.40),
    ]),
    'water-hit-3': dict(top=0.01, loud=-15, stereo=False, layers=[
        L('el:waterhit-3', 0, at=0.00, secs=0.95, hp=70, tilt=(1500, 4), fin=0.002, fout=0.40),
    ]),
    'water-hit-4': dict(top=0.01, loud=-15, stereo=False, layers=[
        L('el:waterhit-4', 0, at=0.00, secs=0.95, hp=70, tilt=(1500, 4), fin=0.002, fout=0.40),
    ]),
    # the charged one lands (and the rain's great spear): a burst take, a hit's slap over its blow, thrown to one side
    'water-burst-1': dict(top=0.02, loud=-13.5, stereo=True, layers=[
        L('el:waterburst-1', 0, at=0.00, secs=2.45, tilt=(1500, 3), fin=0.002, fout=1.0),
        L('el:waterhit-2', -6, at=0.00, secs=0.40, hp=150, tilt=(1500, 3), pan=-0.35, fout=0.20),
    ]),
    'water-burst-2': dict(top=0.02, loud=-13.5, stereo=True, layers=[
        L('el:waterburst-2', 0, at=0.00, secs=2.45, tilt=(1500, 3), fin=0.002, fout=1.0),
        L('el:waterhit-3', -6, at=0.00, secs=0.40, hp=150, tilt=(1500, 3), pan=0.35, fout=0.20),
    ]),
    'water-burst-3': dict(top=0.02, loud=-13.5, stereo=True, layers=[
        L('el:waterburst-3', 0, at=0.00, secs=2.45, tilt=(1500, 3), fin=0.002, fout=1.0),
        L('el:waterhit-4', -6, at=0.00, secs=0.40, hp=150, tilt=(1500, 3), pan=-0.35, fout=0.20),
    ]),
    'water-burst-4': dict(top=0.02, loud=-13.5, stereo=True, layers=[
        L('el:waterburst-4', 0, at=0.00, secs=2.45, tilt=(1500, 3), fin=0.002, fout=1.0),
        L('el:waterhit-1', -6, at=0.00, frm=0.04, secs=0.40, hp=150, tilt=(1500, 3), pan=0.35, fout=0.20),
    ]),
    # ---- the thing itself: a cast's water in the air (a jet's rush, short; falling in pitch as it goes: the page's
    # glide), the lance's (slower, with a cast's whoosh)
    'water-fly-1': dict(top=0.00, loud=-21, stereo=False, layers=[
        L('el:waterjet-1', 0, at=0.00, frm=0.20, secs=0.90, hp=300, lp=7000, fin=0.04, fout=0.35),
    ]),
    'water-fly-2': dict(top=0.00, loud=-21, stereo=False, layers=[
        L('el:waterjet-3', 0, at=0.00, frm=1.90, secs=0.90, hp=300, lp=7000, fin=0.04, fout=0.35),
    ]),
    'water-fly-big': dict(top=0.00, loud=-19, stereo=False, layers=[
        L('el:waterjet-2', 0, at=0.00, frm=1.15, secs=1.30, rate=0.85, hp=150, lp=6000, fin=0.05, fout=0.45),
        L('el:watercast-3', -8, at=0.00, frm=0.25, secs=0.50, hp=200, fout=0.30),
    ]),
    # ---- its particles: the droplets thrown up where it lands, a moment after the slap (what the hits have over
    # 2.2 kHz after their blow, with a few drops; held 2 dB down: so bright a sound is heard louder than it measures)
    'water-drops-1': dict(top=0.00, loud=-23, stereo=False, layers=[
        L('el:waterhit-3', 0, at=0.00, frm=0.30, secs=0.85, hp=2200, lp=8000, fin=0.02, fout=0.40),
        L('el:waterdrip-2', -6, at=0.15, frm=0.40, secs=0.70, hp=300, lp=6500, fout=0.30),
    ]),
    'water-drops-2': dict(top=0.00, loud=-23, stereo=False, layers=[
        L('el:waterhit-4', 0, at=0.00, frm=0.30, secs=0.85, hp=2200, lp=8000, fin=0.02, fout=0.40),
        L('el:waterdrip-3', -6, at=0.10, frm=0.35, secs=0.70, hp=300, lp=6500, fout=0.30),
    ]),
    'water-drops-big': dict(top=0.00, loud=-21, stereo=True, layers=[
        L('el:waterburst-1', 0, at=0.00, frm=0.60, secs=1.60, hp=1800, lp=8000, fin=0.05, fout=0.80),
        L('el:waterburst-4', -3, at=0.10, frm=0.70, secs=1.50, hp=1800, lp=8000, pan=0.4, fout=0.80),
        L('el:waterdrip-1', -6, at=0.30, frm=0.40, secs=1.20, hp=300, lp=6500, pan=-0.4, fout=0.50),
    ]),
    # ---- what is left: drops falling on the wet ground (after a small one, no more than one in half a second);
    # after the charged one, a puddle's drops and trickle for four seconds. Held under 6 kHz: no drop is a "วิ้ง"
    'water-drip': dict(top=0.00, loud=-27, stereo=False, layers=[
        L('el:waterdrip-4', 0, at=0.00, frm=0.15, secs=1.60, hp=250, lp=6000, fin=0.05, fout=0.60),
    ]),
    'water-puddle': dict(top=0.00, loud=-23, stereo=True, layers=[
        L('el:waterdrip-1', 0, at=0.00, frm=0.20, secs=1.80, hp=200, lp=6000, pan=-0.3, fout=0.40),
        L('el:waterdrip-2', -2, at=1.20, frm=0.30, secs=1.70, hp=200, lp=6000, pan=0.3, fout=0.60),
        L('el:waterdrip-3', -4, at=2.40, frm=0.30, secs=1.60, hp=200, lp=5500, fout=0.90),
        L('el:waterburst-2', -14, at=0.00, frm=1.20, secs=2.00, lp=1200, fin=0.30, fout=1.20),
    ]),
    # ---- 💦 บีมน้ำ (vfx-water-stream.js made big, 8 Dec 2026: THE WATER BEAM'S TAKES, above; until then ลำน้ำ's two
    # pieces were here, the jet's charge and its spray). The water gathering between her hands (heard.beam 'charge'):
    # a swirl from her press, the hum rising under it. Made 4.9 s long when the beam was held to charge (its first
    # day); since it fires as it is held, only its first third of a second is heard, faded under the blast
    'water-beam-charge-1': dict(top=0.00, loud=-19, stereo=True, layers=[
        L('el:beamcharge-4', 0, at=0.00, frm=0.30, secs=1.60, hp=120, tilt=(1500, 2), fin=0.25, fout=0.35, pout=0.5, even=0.5),
        L('el:beamcharge-2', -1, at=1.30, frm=0.20, secs=2.00, hp=120, tilt=(1500, 2), fin=0.30, pin=0.5, fout=0.35, pout=0.5, even=0.6),
        L('el:beamcharge-4', 0, at=3.00, frm=0.45, secs=1.40, hp=120, tilt=(1500, 2), fin=0.30, pin=0.5, fout=0.30, pout=0.5, even=0.5),
        L('el:beamcharge-2', -1, at=4.10, frm=2.20, secs=0.80, hp=120, tilt=(1500, 2), fin=0.30, pin=0.5, fout=0.50),
        L('el:beamcharge-1', -2, at=0.00, frm=0.60, secs=2.70, hp=45, tilt=(1500, 5), fin=0.40, fout=0.60, pout=0.5),
        L('el:beamcharge-1', -3, at=2.10, frm=1.50, secs=1.30, hp=45, tilt=(1500, 5), fin=0.40, pin=0.5, fout=0.40, pout=0.5),
        L('el:beamcharge-1', -3, at=3.30, frm=1.50, secs=1.60, hp=45, tilt=(1500, 5), fin=0.40, pin=0.5, fout=0.70),
        L('el:beamcharge-3', -5, at=0.95, frm=0.12, secs=1.60, hp=200, pan=-0.3, fin=0.35, fout=0.80),
    ]),
    'water-beam-charge-2': dict(top=0.00, loud=-19, stereo=True, layers=[
        L('el:beamcharge-2', 0, at=0.00, frm=0.00, secs=3.10, hp=120, tilt=(1500, 2), fin=0.20, fout=0.40, pout=0.5, even=0.6),
        L('el:beamcharge-4', -1, at=2.75, frm=0.40, secs=1.40, hp=120, tilt=(1500, 2), fin=0.35, pin=0.5, fout=0.35, pout=0.5, even=0.5),
        L('el:beamcharge-2', -1, at=3.85, frm=0.40, secs=1.05, hp=120, tilt=(1500, 2), fin=0.30, pin=0.5, fout=0.60, even=0.6),
        L('el:beamcharge-1', -2, at=0.00, frm=0.60, secs=2.70, hp=45, tilt=(1500, 5), fin=0.40, fout=0.60, pout=0.5),
        L('el:beamcharge-1', -3, at=2.10, frm=1.50, secs=1.30, hp=45, tilt=(1500, 5), fin=0.40, pin=0.5, fout=0.40, pout=0.5),
        L('el:beamcharge-1', -3, at=3.30, frm=1.50, secs=1.60, hp=45, tilt=(1500, 5), fin=0.40, pin=0.5, fout=0.70),
        L('el:beamcharge-4', -4, at=0.85, frm=0.40, secs=1.40, hp=150, pan=0.3, fin=0.40, fout=0.60),
        L('el:beamcharge-3', -5, at=1.05, frm=0.12, secs=1.50, hp=200, pan=-0.3, fin=0.35, fout=0.80),
    ]),
    # it pours (heard.beam 'fire'; top: the water leaves her hands): a fire take's blast, then its roar laid on into
    # itself again and again (0.7 s of it each time, crossed over 0.15 s), the steady jet's rushing water over it (a
    # phone hears the roar by it; it goes over into its own beginning, as the stream's did), a second jet to one side, a
    # charge take's swirl to the other. 4.4 s: held, it pours 3.5 s at most, and the page lets it die as she lets go
    'water-beam-fire-1': dict(top=0.06, loud=-14, stereo=True, layers=[
        L('el:beamfire-1', 0, at=0.00, frm=0.02, secs=1.55, hp=45, tilt=(1500, 4), fin=0.004, fout=0.15, pout=0.5),
        L('el:beamfire-1', -1, at=1.40, frm=0.70, secs=0.85, hp=45, tilt=(1500, 4), fin=0.15, pin=0.5, fout=0.15, pout=0.5),
        L('el:beamfire-1', -1, at=2.10, frm=0.70, secs=0.85, hp=45, tilt=(1500, 4), fin=0.15, pin=0.5, fout=0.15, pout=0.5),
        L('el:beamfire-1', -1, at=2.80, frm=0.70, secs=0.85, hp=45, tilt=(1500, 4), fin=0.15, pin=0.5, fout=0.15, pout=0.5),
        L('el:beamfire-1', -1, at=3.50, frm=0.70, secs=0.90, hp=45, tilt=(1500, 4), fin=0.15, pin=0.5, fout=0.70),
        L('el:waterjet-1', -3, at=0.03, frm=0.00, secs=3.00, hp=250, lp=9000, fin=0.10, fout=0.06, pout=1.0, even=1.0),
        L('el:waterjet-1', -3, at=2.97, frm=0.00, secs=1.45, hp=250, lp=9000, fin=0.06, pin=1.0, fout=0.70, even=1.0),
        L('el:waterjet-2', -7, at=0.40, frm=1.10, secs=1.85, hp=400, lp=9000, fin=0.30, fout=0.40, pout=0.5, even=0.8, pan=-0.35),
        L('el:waterjet-2', -7, at=1.90, frm=1.10, secs=1.85, hp=400, lp=9000, fin=0.40, pin=0.5, fout=0.60, even=0.8, pan=-0.35),
        L('el:beamcharge-4', -7, at=0.10, frm=0.35, secs=1.60, hp=250, fin=0.15, fout=0.60, pan=0.35),
    ]),
    'water-beam-fire-2': dict(top=0.06, loud=-14, stereo=True, layers=[
        L('el:beamfire-2', 0, at=0.00, frm=0.02, secs=1.55, hp=45, tilt=(1500, 4), fin=0.004, fout=0.15, pout=0.5),
        L('el:beamfire-2', -1, at=1.40, frm=0.70, secs=0.85, hp=45, tilt=(1500, 4), fin=0.15, pin=0.5, fout=0.15, pout=0.5),
        L('el:beamfire-2', -1, at=2.10, frm=0.70, secs=0.85, hp=45, tilt=(1500, 4), fin=0.15, pin=0.5, fout=0.15, pout=0.5),
        L('el:beamfire-2', -1, at=2.80, frm=0.70, secs=0.85, hp=45, tilt=(1500, 4), fin=0.15, pin=0.5, fout=0.15, pout=0.5),
        L('el:beamfire-2', -1, at=3.50, frm=0.70, secs=0.90, hp=45, tilt=(1500, 4), fin=0.15, pin=0.5, fout=0.70),
        L('el:waterjet-1', -3, at=0.03, frm=0.00, secs=3.00, hp=250, lp=9000, fin=0.10, fout=0.06, pout=1.0, even=1.0),
        L('el:waterjet-1', -3, at=2.97, frm=0.00, secs=1.45, hp=250, lp=9000, fin=0.06, pin=1.0, fout=0.70, even=1.0),
        L('el:waterjet-2', -7, at=0.40, frm=1.10, secs=1.85, hp=400, lp=9000, fin=0.30, fout=0.40, pout=0.5, even=0.8, pan=0.35),
        L('el:waterjet-2', -7, at=1.90, frm=1.10, secs=1.85, hp=400, lp=9000, fin=0.40, pin=0.5, fout=0.60, even=0.8, pan=0.35),
        L('el:beamcharge-3', -7, at=0.10, frm=0.15, secs=1.60, hp=250, fin=0.15, fout=0.60, pan=-0.35),
    ]),
    'water-beam-fire-3': dict(top=0.06, loud=-14, stereo=True, layers=[
        L('el:beamfire-3', 0, at=0.00, frm=0.02, secs=1.55, hp=45, tilt=(1500, 4), fin=0.004, fout=0.15, pout=0.5),
        L('el:beamfire-3', -1, at=1.40, frm=0.70, secs=0.85, hp=45, tilt=(1500, 4), fin=0.15, pin=0.5, fout=0.15, pout=0.5),
        L('el:beamfire-3', -1, at=2.10, frm=0.70, secs=0.85, hp=45, tilt=(1500, 4), fin=0.15, pin=0.5, fout=0.15, pout=0.5),
        L('el:beamfire-3', -1, at=2.80, frm=0.70, secs=0.85, hp=45, tilt=(1500, 4), fin=0.15, pin=0.5, fout=0.15, pout=0.5),
        L('el:beamfire-3', -1, at=3.50, frm=0.70, secs=0.90, hp=45, tilt=(1500, 4), fin=0.15, pin=0.5, fout=0.70),
        L('el:waterjet-1', -3, at=0.03, frm=0.00, secs=3.00, hp=250, lp=9000, fin=0.10, fout=0.06, pout=1.0, even=1.0),
        L('el:waterjet-1', -3, at=2.97, frm=0.00, secs=1.45, hp=250, lp=9000, fin=0.06, pin=1.0, fout=0.70, even=1.0),
        L('el:waterjet-2', -7, at=0.40, frm=1.10, secs=1.85, hp=400, lp=9000, fin=0.30, fout=0.40, pout=0.5, even=0.8, pan=0.35),
        L('el:waterjet-2', -7, at=1.90, frm=1.10, secs=1.85, hp=400, lp=9000, fin=0.40, pin=0.5, fout=0.60, even=0.8, pan=0.35),
        L('el:beamcharge-4', -7, at=0.10, frm=0.35, secs=1.60, hp=250, fin=0.15, fout=0.60, pan=-0.35),
    ]),
    'water-beam-fire-4': dict(top=0.06, loud=-14, stereo=True, layers=[
        L('el:beamfire-4', 0, at=0.00, frm=0.02, secs=1.55, hp=45, tilt=(1500, 4), fin=0.004, fout=0.15, pout=0.5),
        L('el:beamfire-4', -1, at=1.40, frm=0.70, secs=0.85, hp=45, tilt=(1500, 4), fin=0.15, pin=0.5, fout=0.15, pout=0.5),
        L('el:beamfire-4', -1, at=2.10, frm=0.70, secs=0.85, hp=45, tilt=(1500, 4), fin=0.15, pin=0.5, fout=0.15, pout=0.5),
        L('el:beamfire-4', -1, at=2.80, frm=0.70, secs=0.85, hp=45, tilt=(1500, 4), fin=0.15, pin=0.5, fout=0.15, pout=0.5),
        L('el:beamfire-4', -1, at=3.50, frm=0.70, secs=0.90, hp=45, tilt=(1500, 4), fin=0.15, pin=0.5, fout=0.70),
        L('el:waterjet-1', -3, at=0.03, frm=0.00, secs=3.00, hp=250, lp=9000, fin=0.10, fout=0.06, pout=1.0, even=1.0),
        L('el:waterjet-1', -3, at=2.97, frm=0.00, secs=1.45, hp=250, lp=9000, fin=0.06, pin=1.0, fout=0.70, even=1.0),
        L('el:waterjet-2', -7, at=0.40, frm=1.10, secs=1.85, hp=400, lp=9000, fin=0.30, fout=0.40, pout=0.5, even=0.8, pan=-0.35),
        L('el:waterjet-2', -7, at=1.90, frm=1.10, secs=1.85, hp=400, lp=9000, fin=0.40, pin=0.5, fout=0.60, even=0.8, pan=-0.35),
        L('el:beamcharge-3', -7, at=0.10, frm=0.15, secs=1.60, hp=250, fin=0.15, fout=0.60, pan=0.35),
    ]),
    # ---- ↑ ฝนหอก (vfx-water-main.js' rain, heard.rain): the seal opening in the sky (top), the lance gone into it: a
    # jet's rise to it, a burst's blow, a cast's whoosh slowed and going up
    'water-rain-open': dict(top=0.40, loud=-14.5, stereo=True, layers=[
        L('el:waterjet-4', -3, peak=0.40, pre=0.45, frm=1.80, secs=0.90, hp=200, fin=0.25, fout=0.30),
        L('el:waterburst-2', -2, peak=0.42, pre=0.01, secs=1.20, hp=80, tilt=(1500, 3), fout=0.60),
        L('el:watercast-3', -5, peak=0.38, pre=0.20, secs=0.60, rate=0.75, hp=100, fout=0.30),
    ]),
    # the spears coming down: falling water's hiss, from just before the first lands to just after the last (a full
    # rain lands for 2.4 s: 3.2 s of it, and vfx-gym-sounds.js lets it die after the last). The landings: a hit now
    # and then over it (vfx-gym-sounds.js: heard.rain)
    'water-rain-fall': dict(top=0.00, loud=-20, stereo=True, layers=[
        L('el:waterjet-2', 0, at=0.00, frm=1.10, secs=1.85, hp=1200, lp=9000, fin=0.20, fout=0.05, even=0.8, pan=-0.2),
        L('el:waterjet-3', -1, at=1.75, frm=1.60, secs=1.40, hp=1200, lp=9000, fin=0.10, fout=0.60, even=0.8, pan=0.2),
        L('el:waterjet-1', -6, at=0.30, frm=0.50, secs=2.40, hp=2000, lp=9000, fin=0.40, fout=0.80),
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
    # ---- the twelve meteors ("ถ้าไม้ ตาย ตอน อุกาบาทตก อะ เหมือน เสียงปืนกล แก้ เป็น เสียง อุกกาบาต ตก ลง มา ได้ไหม",
    # 5 Dec 2026: a short whoosh and the fire's small sharp burst, twelve times 0.115 s apart, was heard as a machine
    # gun). Each is heard COMING DOWN (top: it lands, 0.08 s before the piece ends: ult-meteor-in) and LANDING as a
    # heavy boom with the ground breaking, no crack: the four big ones near (ult-meteor-hit-big), the eight others far,
    # soft at the front (ult-meteor-hit; vfx-gym-sounds.js lets them come a little late, as sound from farther does);
    # the ground rumbling under them while they fall (ult-meteor-bed). Since that evening her own ElevenLabs takes,
    # four of each ("ไหน ลอง ให้ eleven lab ทำเสียง มา ดู ค่ะ", then "จัดไปให้หนักๆๆ"):
    #   fall-1..4    1.0 s  "Fiery meteor streaking down through the air, deep roaring whoosh of flames rushing closer,
    #                       dropping in pitch": deep roars, the 1st and 3rd loudest at once and dying (played backwards
    #                       here: they swell into the landing), the 2nd and 4th rising over a quarter of a second first
    #   crash-1..4   2.0 s  "Huge meteor slamming into the ground nearby, deep heavy boom, fiery burst and earth
    #                       cracking": broad heavy blasts, three at once, the first after 0.13 s of silence
    #   far-1..4     1.5 s  "Distant meteor impact, muffled deep boom and low rumble far away": all under 120 Hz (a phone
    #                       gives nothing of them: what it hears of a far one is a crash muffled, and earth's thump)
    #   shower-1..4  3.0 s  "Meteor shower raining down, distant fiery impacts under a deep rumbling roar": a rumble
    #                       that begins a quarter to half a second in; the 4th holds two seconds
    # (nothing of them is kept under 60 to 70 Hz: twelve meteors' deepest booms together were over full scale before the
    # page's limiter, which then turned down all of it, what a phone gives too; a phone gives nothing under 150 Hz)
    # (the 1st and 3rd of the falls swell when played backwards, and end on what was their start: on the landing)
    'ult-meteor-in-1': dict(top=0.50, loud=-18, stereo=False, hp=80, cut=0.58, layers=[
        L('el:fall-1', 0, peak=0.50, frm=0.00, secs=0.60, rev=True, bend=(1.06, 0.88), hp=90, tilt=(700, 7), fin=0.20, fout=0.02),
        L('el:fall-4', -4, peak=0.50, frm=0.00, secs=0.42, bend=(1.08, 0.86), hp=90, tilt=(700, 7), fin=0.10, fout=0.07),
    ]),
    'ult-meteor-in-2': dict(top=0.50, loud=-18, stereo=False, hp=80, cut=0.58, layers=[
        L('el:fall-2', 0, peak=0.50, frm=0.00, secs=0.50, bend=(1.08, 0.85), hp=90, tilt=(700, 7), fin=0.12, fout=0.07),
        L('el:fall-1', -3, peak=0.50, frm=0.02, secs=0.52, rev=True, bend=(1.05, 0.90), hp=90, tilt=(700, 7), fin=0.20, fout=0.02),
    ]),
    'ult-meteor-in-3': dict(top=0.50, loud=-18, stereo=False, hp=80, cut=0.58, layers=[
        L('el:fall-3', 0, peak=0.50, frm=0.00, secs=0.60, rev=True, bend=(1.06, 0.88), hp=90, tilt=(700, 7), fin=0.20, fout=0.02),
        L('el:fall-2', -4, peak=0.50, frm=0.05, secs=0.42, bend=(1.08, 0.86), hp=90, tilt=(700, 7), fin=0.10, fout=0.07),
    ]),
    'ult-meteor-in-4': dict(top=0.50, loud=-18, stereo=False, hp=80, cut=0.58, layers=[
        L('el:fall-4', 0, peak=0.50, frm=0.00, secs=0.45, bend=(1.08, 0.85), hp=90, tilt=(700, 7), fin=0.12, fout=0.07),
        L('el:fall-3', -3, peak=0.50, frm=0.00, secs=0.52, rev=True, bend=(1.05, 0.90), hp=90, tilt=(700, 7), fin=0.20, fout=0.02),
    ]),
    # a big one lands near: one of her crashes a little lower and heavier, its roar dying from 0.15 s on, 7 dB down when
    # the next big one lands 0.345 s later (at their full length they were a wall each next one was lost in); a far
    # take's deep boom under it (its weight: all under 220 Hz, and kept 6 dB down: what only headphones give was driving
    # the page's limiter, which then turned down what a phone gives); the ground breaking, grit
    'ult-meteor-hit-big-1': dict(top=0.01, loud=-13, stereo=True, hp=70, layers=[
        L('el:crash-1', 0, at=0.00, frm=0.125, secs=0.90, rate=0.92, tilt=(500, 3), fin=0.003, fout=0.83, pout=3.0),
        L('el:far-1', -6, at=0.00, frm=0.000, secs=1.30, hp=35, lp=220, fin=0.003, fout=0.60),
        L('break/rock@1', -7, peak=0.02, pre=0.02, rate=0.75, hp=150, tilt=(500, 9), fout=0.30, pan=-0.3),
        L('step/gravel@2', -14, at=0.08, rate=0.75, hp=700, fout=0.15, pan=0.3),
    ]),
    'ult-meteor-hit-big-2': dict(top=0.01, loud=-13, stereo=True, hp=70, layers=[
        L('el:crash-2', 0, at=0.00, frm=0.000, secs=0.90, rate=0.90, tilt=(500, 3), fin=0.003, fout=0.85, pout=3.0),
        L('el:far-4', -6, at=0.00, frm=0.045, secs=1.30, hp=35, lp=220, fin=0.003, fout=0.60),
        L('break/rock@2', -7, peak=0.02, pre=0.02, rate=0.70, hp=150, tilt=(500, 9), fout=0.30, pan=0.3),
        L('step/gravel@3', -14, at=0.08, rate=0.75, hp=700, fout=0.15, pan=-0.3),
    ]),
    'ult-meteor-hit-big-3': dict(top=0.01, loud=-13, stereo=True, hp=70, layers=[
        L('el:crash-3', 0, at=0.00, frm=0.000, secs=0.90, rate=0.92, tilt=(500, 3), fin=0.003, fout=0.83, pout=3.0),
        L('el:far-2', -6, at=0.00, frm=0.000, secs=1.30, hp=35, lp=220, fin=0.003, fout=0.60),
        L('break/rock@3', -7, peak=0.02, pre=0.02, rate=0.75, hp=150, tilt=(500, 9), fout=0.30, pan=-0.3),
        L('step/gravel@1', -14, at=0.08, rate=0.75, hp=700, fout=0.15, pan=0.3),
    ]),
    'ult-meteor-hit-big-4': dict(top=0.01, loud=-13, stereo=True, hp=70, layers=[
        L('el:crash-4', 0, at=0.00, frm=0.000, secs=0.90, rate=0.88, tilt=(500, 3), fin=0.003, fout=0.87, pout=3.0),
        L('el:far-3', -6, at=0.00, frm=0.060, secs=1.30, hp=35, lp=220, fin=0.003, fout=0.60),
        L('break/rock@4', -7, peak=0.02, pre=0.02, rate=0.70, hp=150, tilt=(500, 9), fout=0.30, pan=0.3),
        L('step/gravel@2', -14, at=0.08, rate=0.75, hp=700, fout=0.15, pan=-0.3),
    ]),
    # one lands farther off: a crash muffled as far things are (lp: what is far loses its top first; what a phone gives
    # of it) and soft at the front, a far take's deep boom under it (headphones), a dull thump of earth on its moment
    'ult-meteor-hit-1': dict(top=0.0, loud=-17, stereo=False, hp=65, layers=[
        L('el:far-2', -4, at=0.00, frm=0.000, secs=1.20, hp=35, fin=0.010, fout=0.60),
        L('el:crash-3', 0, at=0.00, frm=0.000, secs=0.80, rate=0.85, lp=1000, tilt=(300, 4), fin=0.012, fout=0.45),
        L('land/dirt', -6, at=0.00, rate=0.80, hp=120, lp=1500, fin=0.004, fout=0.15),
    ]),
    'ult-meteor-hit-2': dict(top=0.0, loud=-17, stereo=False, hp=65, layers=[
        L('el:far-3', -4, at=0.00, frm=0.060, secs=1.20, hp=35, fin=0.010, fout=0.60),
        L('el:crash-4', 0, at=0.00, frm=0.000, secs=0.80, rate=0.82, lp=1000, tilt=(300, 4), fin=0.012, fout=0.45),
        L('land/dirt', -6, at=0.00, rate=0.85, hp=120, lp=1500, fin=0.004, fout=0.15),
    ]),
    'ult-meteor-hit-3': dict(top=0.0, loud=-17, stereo=False, hp=65, layers=[
        L('el:far-4', -4, at=0.00, frm=0.045, secs=1.20, hp=35, fin=0.010, fout=0.60),
        L('el:crash-2', 0, at=0.00, frm=0.000, secs=0.80, rate=0.88, lp=1000, tilt=(300, 4), fin=0.012, fout=0.45),
        L('land/dirt', -6, at=0.00, rate=0.90, hp=120, lp=1500, fin=0.004, fout=0.15),
    ]),
    'ult-meteor-hit-4': dict(top=0.0, loud=-17, stereo=False, hp=65, layers=[
        L('el:far-1', -4, at=0.00, frm=0.000, secs=1.20, hp=35, fin=0.010, fout=0.60),
        L('el:crash-1', 0, at=0.00, frm=0.125, secs=0.80, rate=0.85, lp=1000, tilt=(300, 4), fin=0.012, fout=0.45),
        L('land/dirt', -6, at=0.00, rate=0.75, hp=120, lp=1500, fin=0.004, fout=0.15),
    ]),
    # the ground rumbling while they fall (from the first landing; vfx-gym-sounds.js lets it die as the sun falls): her
    # shower that holds, begun on its own first burst; a second one under it, and thunder's roll for what a phone gives
    'ult-meteor-bed': dict(top=0.0, loud=-20, stereo=True, hp=60, layers=[
        L('el:shower-4', 0, at=0.00, frm=0.46, secs=2.30, tilt=(300, 6), fin=0.02, fout=0.80),
        L('el:shower-3', -2, at=0.00, frm=0.40, secs=2.30, tilt=(300, 6), fin=0.15, fout=0.90),
        L('thunder/roll', -6, at=0.10, frm=0.80, secs=2.40, rate=0.85, hp=150, lp=900, fin=0.30, fout=1.00),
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
    # ---------------------------------------------------------------- her live parry (6 Dec 2026)
    # First made with earshot ("ทำ เสียง ค่ะ"), then, the same night, from her ElevenLabs takes ("Eleven lab"; she chose
    # "บาเรียเวทอนิเมะ": a barrier of clear magic that booms short as it takes a blow, its perfect parry a clear, keen
    # ring, nothing shrill, no glass breaking). HER PARRY'S TAKES, above, says what was found in them.
    # a circle of magic opens, gathers for 0.95 s (parry-drill.js' charge) and lets go its bolt: each take's swell,
    # its crest as a phone gives it (200 Hz to 8 kHz: the takes' loudest moment over all is a rumble a little before)
    # laid on that moment (the bolt going); its long ringing tail cut a third of a second after and what
    # it has over 4.2 kHz taken off (the notes that ring highest)
    'parry-cast-1': dict(top=0.95, loud=-19, stereo=False, hp=80, layers=[
        L('el:pcast-3', 0, at=0.329, frm=0.30, secs=1.00, lp=4200, tilt=(500, 6), fin=0.10, fout=0.36),
    ]),
    'parry-cast-2': dict(top=0.95, loud=-19, stereo=False, hp=80, layers=[
        L('el:pcast-2', 0, at=0.384, frm=0.24, secs=0.95, lp=4200, tilt=(500, 6), fin=0.10, fout=0.36),
    ]),
    'parry-cast-3': dict(top=0.95, loud=-19, stereo=False, hp=80, layers=[
        L('el:pcast-1', 0, at=0.60, frm=0.20, secs=0.62, rate=0.72, lp=4200, tilt=(500, 6), fin=0.08, fout=0.36),
        L('el:pcast-4', -8, at=0.316, frm=0.30, secs=0.75, lp=3500, tilt=(500, 6), fin=0.20, fout=0.10),
    ]),
    # she presses: the shields open. The takes are shimmers two or three seconds long that ring; a shield opens in
    # under a tenth of a second and she has asked for nothing that rings on: only each take's first quarter second
    'parry-raise-1': dict(top=0.01, loud=-24, stereo=False, hp=300, layers=[
        L('el:praise-4', 0, at=0.0, frm=0.045, secs=0.28, lp=7000, fin=0.012, fout=0.20),
    ]),
    'parry-raise-2': dict(top=0.01, loud=-24, stereo=False, hp=300, layers=[
        L('el:praise-1', 0, at=0.0, frm=0.022, secs=0.26, lp=7000, fin=0.012, fout=0.19),
    ]),
    'parry-raise-3': dict(top=0.01, loud=-24, stereo=False, hp=300, layers=[
        L('el:praise-3', 0, at=0.0, frm=0.085, secs=0.30, lp=7000, fin=0.012, fout=0.21),
    ]),
    # a blow taken: each take from its blow (its boom, 0.6 s); and what each take has two or three seconds in, its
    # panels breaking apart, laid 0.09 s after the blow, where the shield is seen to break (vfx-hex-parry.js' hold)
    'parry-take-1': dict(top=0.01, loud=-16, stereo=False, hp=70, layers=[
        L('el:ptake-1', 0, at=0.0, frm=0.044, secs=0.62, hp=90, tilt=(600, 5), fin=0.004, fout=0.32),
        L('el:ptake-1', -7, at=0.09, frm=2.20, secs=0.42, hp=700, fin=0.004, fout=0.26),
    ]),
    'parry-take-2': dict(top=0.01, loud=-16, stereo=False, hp=70, layers=[
        L('el:ptake-2', 0, at=0.0, frm=0.037, secs=0.52, hp=90, tilt=(600, 5), fin=0.004, fout=0.24),
        L('el:ptake-2', -5, at=0.09, frm=2.28, secs=0.24, hp=700, fin=0.004, fout=0.14),
    ]),
    'parry-take-3': dict(top=0.01, loud=-16, stereo=False, hp=70, layers=[
        L('el:ptake-3', 0, at=0.0, frm=0.081, secs=0.60, hp=90, tilt=(600, 5), fin=0.004, fout=0.32),
        L('el:ptake-3', -7, at=0.09, frm=2.43, secs=0.30, hp=700, fin=0.004, fout=0.18),
    ]),
    'parry-take-4': dict(top=0.01, loud=-16, stereo=False, hp=70, layers=[
        L('el:ptake-4', 0, at=0.0, frm=0.008, secs=0.62, hp=90, tilt=(600, 5), fin=0.004, fout=0.32),
        L('el:ptake-4', -7, at=0.09, frm=3.23, secs=0.36, hp=700, fin=0.004, fout=0.22),
    ]),
    # taken at the last moment. Two of the takes have the ring she chose (a clear note at 4.5 kHz over the blow): each
    # is a perfect parry, from its blow, its ring let die over a second; one of the two that have no ring lies under
    # each, low, for the weight of the blow
    'parry-perfect-1': dict(top=0.01, loud=-13, stereo=True, hp=50, layers=[
        L('el:pperfect-3', 0, at=0.0, frm=0.088, secs=0.85, tilt=(500, 5), fin=0.004, fout=0.60),
        L('el:pperfect-4', -5, at=0.0, frm=0.018, secs=0.60, lp=2500, fin=0.004, fout=0.35),
    ]),
    'parry-perfect-2': dict(top=0.01, loud=-13, stereo=True, hp=50, layers=[
        L('el:pperfect-1', 0, at=0.0, frm=0.044, secs=1.10, tilt=(500, 5), fin=0.004, fout=0.70),
        L('el:pperfect-2', -5, at=0.0, frm=0.053, secs=0.50, lp=2500, fin=0.004, fout=0.30),
    ]),
    # not taken: it strikes her. Her takes are nine tenths under 200 Hz, which a phone does not give: what they have
    # above 300 Hz is lifted
    'parry-struck-1': dict(top=0.01, loud=-14, stereo=False, hp=70, layers=[
        L('el:pstruck-4', 0, at=0.0, frm=0.222, secs=0.80, tilt=(300, 9), fin=0.004, fout=0.50),
    ]),
    'parry-struck-2': dict(top=0.01, loud=-14, stereo=False, hp=70, layers=[
        L('el:pstruck-2', 0, at=0.0, frm=0.025, secs=0.70, tilt=(300, 9), fin=0.004, fout=0.45),
    ]),
    'parry-struck-3': dict(top=0.01, loud=-14, stereo=False, hp=70, layers=[
        L('el:pstruck-1', 0, at=0.0, frm=0.089, secs=0.80, tilt=(300, 9), fin=0.004, fout=0.50),
    ]),
    'parry-struck-4': dict(top=0.01, loud=-14, stereo=False, hp=70, layers=[
        L('el:pstruck-3', 0, at=0.0, frm=0.139, secs=0.80, tilt=(300, 9), fin=0.004, fout=0.50),
    ]),
    # the bolt thrown back bursts in the circle it came from, nine metres off: small and soft (earshot's: no take was
    # asked for it)
    'parry-back': dict(top=0.01, loud=-22, stereo=False, hp=200, layers=[
        L('pop/soft', 0, peak=0.01, pre=0.01, rate=0.8),
        L('whoosh/airy', -4, peak=0.03, pre=0.03, lp=4500, fout=0.25),
        L('hit/drop', -8, peak=0.012, pre=0.012, rate=1.3),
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


class NoTake(Exception):
    pass


def take(src_dir, tid):
    """One of her ElevenLabs takes (TAKES: its name is how her download's file name ends), 48 kHz, two channels."""
    dirs = (os.environ.get('TAKES') or os.path.join(src_dir, 'takes')).split(os.pathsep)
    found = [os.path.join(d, f) for d in dirs if os.path.isdir(d) for f in os.listdir(d) if f.endswith(TAKES[tid] + '.mp3')]
    if not found:
        raise NoTake('%s (…%s.mp3) is not in %s' % (tid, TAKES[tid], os.pathsep.join(dirs)))
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', found[0], '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(np.float64).reshape(-1, 2)


def source(src_dir, sid):
    if sid == 'synth:screech':
        return screech()
    if sid.startswith('el:'):
        return take(src_dir, sid[3:])
    sid, _, seed = sid.partition('@')                       # 'step/stone@2': earshot's seed 2 of it, another stone
    seed = int(seed or SEED)
    wav = os.path.join(src_dir, sid.replace('/', '_') + ('' if seed == SEED else '_s%d' % seed) + '.wav')
    if not os.path.exists(wav):
        earshot = os.environ.get('EARSHOT') or shutil.which('earshot')
        if not earshot:
            sys.exit('earshot is not on the PATH (EARSHOT=/path/to/earshot): cannot make ' + sid)
        subprocess.run([earshot, 'make', '--sound', sid, '--seed', str(seed), '-o', wav], check=True, capture_output=True)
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
    if a['bend']:                                           # its rate going from one to the other as it plays
        r0, r1 = a['bend']
        r = np.linspace(r0, r1, int(2 * len(y) / (r0 + r1)))
        x = np.cumsum(r) - r[0]
        x = x[x <= len(y) - 1]
        y = np.stack([np.interp(x, np.arange(len(y)), y[:, c]) for c in range(2)], 1)
    elif a['rate'] != 1.0:                                  # slower or faster: lower and longer together
        n = int(len(y) / a['rate'])
        x = np.arange(n) * a['rate']
        y = np.stack([np.interp(x, np.arange(len(y)), y[:, c]) for c in range(2)], 1)
    if a['hp']:
        y = signal.sosfiltfilt(signal.butter(2, a['hp'], 'hp', fs=SR, output='sos'), y, axis=0)
    if a['lp']:
        y = signal.sosfiltfilt(signal.butter(2, a['lp'], 'lp', fs=SR, output='sos'), y, axis=0)
    if a['tilt']:                                           # what lies over so many Hz, lifted by so many dB
        f, db = a['tilt']
        y = y + (10 ** (db / 20) - 1) * signal.sosfiltfilt(signal.butter(1, f, 'hp', fs=SR, output='sos'), y, axis=0)
    if a['even']:                                           # a bed made steady: its swells over so many s levelled out
        e = np.sqrt(ndimage.uniform_filter1d((y ** 2).mean(1), size=int(a['even'] * SR), mode='nearest'))
        y = y / np.maximum(e, e.max() * 0.05)[:, None] ** 0.8
    y = y / max(1e-9, np.max(np.abs(y)))                    # (each layer from its own peak: db is then its level)
    if a['pan'] is not None:                                # to one side (-1 left .. 1 right): a thing thrown there
        m, th = y.mean(1), (a['pan'] + 1) * np.pi / 4
        y = np.stack([m * np.cos(th), m * np.sin(th)], 1) * 2 ** 0.5
    if a['pre'] is not None:
        y = y[max(0, int((env_peak(y) - a['pre']) * SR)):]
    nin, nout = min(len(y), int(a['fin'] * SR)), min(len(y), int(a['fout'] * SR))
    if nin > 1:
        y[:nin] *= np.linspace(0, 1, nin)[:, None] ** a['pin']
    if nout > 1:
        y[-nout:] *= np.linspace(1, 0, nout)[:, None] ** a['pout']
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
        try:
            make(src_dir, name)
        except NoTake as err:
            print('  %-13s left as it is: %s' % (name, err))
