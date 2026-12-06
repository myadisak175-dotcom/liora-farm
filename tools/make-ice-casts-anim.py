#!/usr/bin/env python3
"""Make her ice combo for the VFX gym (vfx-gym.html, ❄️ น้ำแข็ง, the คอมโบ button) into ice-casts-anim.js: how her body goes
through the ice's basic combo. Asked for on 6 Dec 2026 ("เรา น่าจะต้องทำ คอมโบพื้นฐาน ของ ท่า น้ำแข็ง เหมือน กับ ของท่า น้ำ
แล้วละ แบบ ครั้งที่สี่ ปัด น้ำแข็งเป็น วงครึ่งเสี้ยว"); she chose needles of ice, one, then two, then three, a fourth beat
that sweeps thorns of ice up in an arc before her, and the ice's own body: sharp ("ท่าของน้ำแข็งเอง คมๆ"; on 5 Dec she
had chosen a body language for each element, the ice's sharp and exact, the library's moves first).

The ice's body is a swordswoman's with no sword: her hand is the blade (flat, fingers together), and what it cuts
loose is the ice. Four beats, each going on from where the one before leaves her, all from the library's sword moves
(Quaternius, CC0):

  ic_1   <- Sword_Regular_A           her feet switch into a long stance, side on and low, as she drops, and her right
            and Sword_Regular_A_Rec    hand cuts up across her: one needle leaves as it goes through the line to what
                                       she casts at; left alone, she steps back up out of it (the library's own way up)
  ic_2   <- Sword_Regular_B           the cut back, level, out to her right, her feet turning where they stand: two
            and Sword_Regular_B_Rec    needles
  ic_3   <- Sword_Attack              her hand up behind her and down through the line: three needles
  ic_4   <- Sword_Heavy_Combo          the sweep, with her other hand: coiled round to her left where she stands, then
            (its first cut, left       her left hand swept level right round before her to her right, her feet
            for right)                 switching under her as she turns (her back foot swung through); the thorns of ice
                                       come up under her hand in turn (vfx-gym.html, on the beat `thorns`); held, and up

What is kept of each library move: its body, its arms, the turn of its hips, its order. What is made again (README,
"The animation standard"; the fire casts' kit, tools/make-fire-casts-anim.py, and the magic combo's are used):

  - Her feet are put, not copied. The library's feet slide over the ground where they step, and in the heavy cut one
    goes 1.15 m between two of its frames. Hers stand in the library's stances (measured from where its feet stand at
    rest, put as far from where hers do) and go from one to the next only where a beat says: a step, lifted on its way
    by how far it goes, or a turn on the spot, on the ball of the foot. Her legs are laid on them by IK; her hips are
    over her feet as the library's are over its own, DEPTH of its drop, and brought down until both legs reach.
  - Pace. The library's cuts go through 150 degrees between two frames and hardly move in the next. Each beat's time
    is one smooth curve (paced), and through the cut her hand goes at one even pace: 15 to 17 m/s at most, no bone
    more than 31 degrees in a frame (the tool prints both, and how far a foot on the ground goes in a frame: under a
    millimetre).
  - Her standing pose is the base: ic_1 begins in it, and every beat left alone ends in it. A beat begun as the one
    before may be cut (`cancel`) begins in the pose that one has then.
  - Her cutting hand is a blade while it cuts (flat, fingers straight); her other hand is half open.
  - Her head stays on what she casts at.

ICE_CASTS says, for each clip: how long it is (`dur`); when the ice leaves her hand (`hit`: the needles; ic_4: the
moment her hand is level before her, half way round); which hand (`hand`); when the next beat may begin (`cancel`) or,
after the last, she may act again (`again`); where her fingers are as it leaves (`at`: [her left, up, ahead] from her
root, in hips heights). ic_4 also: `sweep`: [s her hand's sweep begins, s it ends], `arc`: [degrees round her root her
hand is at those two moments: 0 ahead, + to her left], `reach` and `height` of her hand through it (hips heights),
`thorns`: [s her hand is over one end of the arc its thorns of ice come up over, s over the other], `thornsArc`: those
two ends (degrees), and `beats`: { sweep, thorns }: what the page is told as her move comes to them. Times are seconds
at the pace the clip is made. Usage (from the repo folder; needs numpy; nothing but the library is needed):

  python3 tools/make-ice-casts-anim.py
"""
import importlib.util
import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from vrma_pose import LIB, REPO, slerp_m  # noqa: E402


def _tool(name, file):
    spec = importlib.util.spec_from_file_location(name, os.path.join(HERE, file))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


fc = _tool("fire_casts", "make-fire-casts-anim.py")      # the fire casts' kit (itself on the magic combo's)
mc, mj = fc.mc, fc.mj
sk, HH, FPS, SIDES = mc.sk, mc.HH, mc.FPS, mc.SIDES
Pose, blend, settle, look_ahead, bump, mono, ease = mc.Pose, mc.blend, mc.settle, mc.look_ahead, mc.bump, mc.mono, mc.ease
IDLE, IDLE_TOE, FINGERS = fc.IDLE, mc.IDLE_TOE, mc.FINGERS

DEPTH = 0.80             # of the swordsman's drop: his hips go down 0.31 m from standing; hers, this much of it
LIB_STAND = 0.877        # the library's hips as it stands (m)
BLADE = 1.0              # her cutting hand: 0 as it hangs, 1 flat
OPEN = 0.4               # her other hand
THORNS = 100.0           # degrees each side of straight ahead the sweep's thorns of ice come up over (vfx-gym.html raises them
#                          under her hand: `thorns` says when it is over each end of that arc)
HIGH = 0.675             # her hips no higher than this (m) while her feet are in the long stance (her knees never locked)

# ---- where her feet stand (the ball of each foot: m to her left, m ahead, degrees it points: 0 ahead, + to her left,
# radians it is tipped up onto its ball). The library's own stances, measured from where its feet stand at rest and put
# as far from where hers do
STAND = {s: (float(IDLE_TOE[s][0]), float(IDLE_TOE[s][2]), float(mc.IDLE_YAW[s]), 0.0) for s in SIDES}
CX = (STAND["left"][0] + STAND["right"][0]) / 2            # the middle of her feet: what the sweep is mirrored about
LONG = {"left": (0.271, -0.58, 81.8, 0.0), "right": (-0.212, 0.12, 14.2, 0.0)}       # Sword_Regular_A's last stance: side on
LONG_B = {"left": (0.271, -0.58, -3.5, 0.57), "right": (-0.212, 0.12, -14.5, 0.0)}   # B's: turned back on the spot, the back foot on its ball
LONG_C = {"left": (0.271, -0.58, 18.0, 0.60), "right": (-0.212, 0.12, 10.0, 0.0)}    # the chop's (Sword_Attack)
# the heavy combo's coil and its last stance (its left, its right), mirrored below for her left-handed sweep
H_COIL = {"left": (0.173, 0.302, -58.1, 0.0), "right": (-0.236, -0.569, -123.1, 0.0)}
H_LAST = {"left": (0.277, -0.583, 97.9, 0.0), "right": (0.082, 0.248, 94.4, 0.0)}


def mirrored_stance(st):
    return {"left": (2 * CX - st["right"][0], st["right"][1], -st["right"][2], st["right"][3]),
            "right": (2 * CX - st["left"][0], st["left"][1], -st["left"][2], st["left"][3])}


COIL = {s: LONG[s][:2] + mirrored_stance(H_COIL)[s][2:] for s in SIDES}     # coiled where she stands: her feet turn, no more
LAST = mirrored_stance(H_LAST)

# ---- the four beats: her times (s from the press). parts: (her time from, to; the library's time from, to; how): `cut`:
# her hand's way through it made even (paced, below). Then when each foot goes (from, to)
I1 = dict(src="Sword_Regular_A", rec="Sword_Regular_A_Rec", enter=0.08, cancel=0.33,
          parts=[(0.0, 0.16, 0.0, 0.19, ""), (0.16, 0.29, 0.19, 0.30, "cut"), (0.29, 0.44, 0.30, 0.433, "")],
          into={"right": (0.03, 0.15), "left": (0.05, 0.18)},             # the switch into the long stance, as she drops
          rise=(0.44, 0.98), out={"left": (0.50, 0.70), "right": (0.68, 0.88)})
I2 = dict(src="Sword_Regular_B", rec="Sword_Regular_B_Rec", enter=0.08, cancel=0.31,
          parts=[(0.0, 0.10, 0.04, 0.16, ""), (0.10, 0.25, 0.16, 0.31, "cut"), (0.25, 0.42, 0.31, 0.533, "")],
          turn=(0.09, 0.25), rise=(0.42, 0.98), out={"left": (0.49, 0.70), "right": (0.68, 0.88)})
I3 = dict(src="Sword_Attack", enter=0.10, cancel=0.36,
          parts=[(0.0, 0.13, 0.18, 0.30, ""), (0.13, 0.28, 0.30, 0.48, "cut"), (0.28, 0.46, 0.48, 0.62, "")],
          turn=(0.12, 0.28), rise=(0.46, 0.98), out={"left": (0.51, 0.72), "right": (0.70, 0.88)})
I4 = dict(src="Sword_Heavy_Combo", enter=0.16, again=0.68,
          parts=[(0.0, 0.19, 0.20, 0.36, ""), (0.19, 0.42, 0.36, 0.55, "cut"), (0.42, 0.64, 0.55, 0.74, "")],
          turn=(0.02, 0.19), switch={"left": (0.24, 0.39), "right": (0.26, 0.42)},     # the switch through the sweep: her back foot swung through
          rise=(0.64, 1.10), out={"right": (0.68, 0.86), "left": (0.80, 0.98)})


# ---------------------------------------------------------------- the library's sword moves, laid on her

M = np.diag([-1.0, 1.0, 1.0])


def other(b):
    return "right" + b[4:] if b.startswith("left") else "left" + b[5:] if b.startswith("right") else b


class Body:
    """One of the library's sword moves: its bones' turns, and where its hips are from the middle of its own feet at that
    moment (hers are put as far from the middle of hers, wherever her feet are then: over her feet as it is over
    its), DEPTH of its drop. mirror: left for right. height: what is made of its hips' height (m), after DEPTH."""

    def __init__(self, name, mirror=False, height=None):
        self.clip = mj.Clip(os.path.join(LIB, f"{name}.vrma"))
        self.end = float(self.clip.times[-1])
        self.mirror, self.height = mirror, height or (lambda y: y)

    def at(self, s):
        """-> her bones' turns, and her hips: (m to her left of the middle of her feet, m up, m ahead of it)."""
        L, h = self.clip.at(min(self.end, max(0.0, s)))
        _, P = mj.fk(L, h)
        c = (P["leftToes"] + P["rightToes"]) / 2
        dx = float(h[0] - c[0])
        if self.mirror:
            L, dx = {b: M @ L[other(b)] @ M for b in L}, -dx
        y = self.height(mj.IDLE_HIPS[1] - (LIB_STAND - float(h[1])) * DEPTH)
        return dict(L), np.array([dx, y, float(h[2] - c[2])])


def paced(body, side, parts):
    """Her time -> the library's, through a move's parts (above): one smooth curve that never turns back. Through a
    `cut` her hand goes at one even pace (points put at equal lengths of its way): the library's own cuts go through
    150 degrees between two of its frames and hardly move in the next."""
    pts = [(parts[0][0], parts[0][2])]
    for t0, t1, s0, s1, how in parts:
        if how == "cut":
            ss = np.linspace(s0, s1, 240)
            at = np.array([mj.fk(*body.at(x))[1][f"{side}Hand"] for x in ss])
            far = np.concatenate([[0.0], np.cumsum(np.linalg.norm(np.diff(at, axis=0), axis=1))])
            for k in range(1, CUT_POINTS):
                pts.append((t0 + (t1 - t0) * k / CUT_POINTS, float(np.interp(far[-1] * k / CUT_POINTS, far, ss))))
            paced.far = float(far[-1])
        pts.append((t1, s1))
    return mono(pts)


CUT_POINTS = 6


class Foot:
    """One foot's way through a beat: where it stands, and each time it goes (a step: lifted on its way by how far it
    goes; a turn on the spot: on its ball, never lifted). Its turns are taken as they are written (123 to -94 goes
    through 0: the way her body turns)."""

    def __init__(self, side, start):
        self.side, self.start, self.moves = side, start, []

    def to(self, t0, t1, stance, lift=None):
        a = self.moves[-1][3] if self.moves else self.start
        far = math.hypot(stance[0] - a[0], stance[1] - a[1])
        self.moves.append((t0, t1, a, stance, (min(0.11, 0.035 + 0.09 * far) if far > 0.03 else 0.0) if lift is None else lift))
        return self

    def at(self, t):
        st, up = self.start, 0.0
        for t0, t1, a, b, lift in self.moves:
            if t <= t0:
                break
            if t >= t1:
                st = b
                continue
            u = (t - t0) / (t1 - t0)
            w = ease(u)
            st = tuple(a[i] + (b[i] - a[i]) * w for i in range(4))
            up = lift * math.sin(math.pi * u) ** 1.5
            break
        toe = np.array([st[0], mc.GROUND + up, st[1]])
        return (toe, mc.foot_turned(self.side, st[2], st[3]), None)


def laid(body, feet, k_right=0.0, k_left=0.0):
    """Her body (bones' turns, hips) on her feet: her hips brought down until both legs reach (her knees a little bent
    in the long stance), her cutting hand a blade, her head on what she casts at."""
    L, off = body
    mid = (feet["left"][0] + feet["right"][0]) / 2
    hips = np.array([mid[0] + off[0], off[1], mid[2] + off[2]])
    return reached(Pose(L, hips, feet), k_right, k_left)


def reached(p, k_right=0.0, k_left=0.0):
    """A pose on her feet, her hips brought down until both legs reach; her hands and her head as laid() says."""
    hips = p.hips.copy()
    for _ in range(6):
        settle.short = 0.0
        settle(Pose(p.L, hips, p.feet))
        if settle.short < 0.002:
            break
        hips[1] -= settle.short + 0.004
    return look_ahead(hands(Pose(p.L, hips, p.feet), k_right, k_left))


def hands(p, right, left):
    """Her hands: 0 half open as she waits (OPEN), 1 a blade (flat, fingers straight)."""
    L = dict(p.L)
    for b in FINGERS:
        k = right if b.startswith("right") else left
        L[b] = slerp_m(mj.IDLE_L[b], np.eye(3), OPEN + (BLADE - OPEN) * min(1.0, max(0.0, k)))
    return Pose(L, p.hips, p.feet)


def carried(a, b, u, feet):
    """From pose a to pose b, u of the way, her body carried as the fire casts' key poses are (her back first, her arms
    and legs a little after, a little past and back), on the feet given."""
    L = {}
    for bone in sk.node:
        v = u - fc.LAG[bone] / 0.36
        L[bone] = slerp_m(a.L[bone], b.L[bone], fc.overshoot(v, 0.06))
    w = ease(u)
    return Pose(L, a.hips * (1 - w) + b.hips * w, feet)


def world(p):
    L, h = settle(p)
    return mj.fk(L, h)


def fingers_at(p, side="right"):
    """Where the tips of her hand's fingers are (m, her root's frame): what the ice leaves from."""
    R, P = world(p)
    hand, mid = P[f"{side}Hand"], P[f"{side}MiddleProximal"]
    return hand + (mid - hand) * 2.1


def bearing(v):
    """Degrees round her root a place is: 0 ahead, + to her left."""
    return math.degrees(math.atan2(v[0], v[2]))


def through(pose, a, b, side="right"):
    """The moment (s), between a and b, her hand goes through the line ahead of her shoulder."""
    best, at = 1e9, a
    for i in range(int((b - a) * 600) + 1):
        t = a + i / 600
        R, P = world(pose(t))
        d = abs(bearing(P[f"{side}Hand"] - P[f"{side}UpperArm"]))
        if d < best:
            best, at = d, t
    return round(at, 3)


def hh(v):
    return [round(float(x) / HH, 4) for x in v]


# ---------------------------------------------------------------- the moves

def build():
    clips, marks, notes = {}, {}, []
    low = lambda y: min(y, HIGH)
    A, AR = Body(I1["src"]), Body(I1["rec"])
    B, BR = Body(I2["src"]), Body(I2["rec"])
    CH = Body(I3["src"], height=low)
    HV = Body(I4["src"], mirror=True)
    way_up = lambda u: 0.3 * min(1.0, max(0.0, u)) + 0.7 * ease(u)       # (the library's way up, begun gently)

    def done(name, m, pose, dur, hand="R", extra=None):
        frames = mc.frames_of(pose, dur)
        clips[name] = (frames, False)
        mk = {"dur": round(dur, 4), "hand": hand, "hit": m["hit"]}
        for k in ("cancel", "again"):
            if k in m:
                mk[k] = m[k]
        if extra:
            mk.update(extra)
        marks[name] = mk
        notes.append(f"//   {name:<5} {dur:.2f} s: the ice leaves her {'right' if hand == 'R' else 'left'} hand at {m['hit']:.2f} s"
                     + (f", the next beat from {m['cancel']:.2f} s" if "cancel" in m else "")
                     + (f", she may act again from {m['again']:.2f} s" if "again" in m else ""))
        # measured: a foot on the ground between two frames, her fastest hand against her hips, the most a bone turns
        slide, fast, turn, prev, prevL, most = 0.0, 0.0, 0.0, None, None, ""
        side = "right" if hand == "R" else "left"
        for L, h in frames:
            R, P = mj.fk(L, h)
            if prev is not None:
                for s_ in SIDES:
                    a_, b_ = prev[f"{s_}Toes"], P[f"{s_}Toes"]
                    if max(a_[1], b_[1]) < mc.GROUND + 0.004:
                        slide = max(slide, math.hypot(b_[0] - a_[0], b_[2] - a_[2]))
                v = (P[f"{side}Hand"] - P["hips"]) - (prev[f"{side}Hand"] - prev["hips"])
                fast = max(fast, float(np.linalg.norm(v)) * FPS)
                for b_ in sk.node:
                    c = (np.trace(prevL[b_].T @ L[b_]) - 1) / 2
                    d_ = math.degrees(math.acos(max(-1.0, min(1.0, c))))
                    if d_ > turn and not any(f_ in b_ for f_ in ("Thumb", "Index", "Middle", "Ring", "Little")):
                        turn, most = d_, b_
            prev, prevL = P, L
        lowest = min(h[1] for _, h in frames)
        print(f"{name}: {dur:.2f} s, {len(frames)} frames; hips lowest {lowest:.3f} (standing {mj.IDLE_HIPS[1]:.3f}); a foot on the "
              f"ground goes {slide * 1000:.1f} mm in a frame at most; her {side} hand against her hips {fast:.1f} m/s at most; "
              f"no bone turns more than {turn:.0f} degrees in a frame ({most})")
        return frames

    def rise(held, t, m, feet):
        """Up out of a beat into her standing pose: carried from the pose she holds, on her feet as they step back."""
        return carried(held, IDLE, (t - m["rise"][0]) / (m["rise"][1] - m["rise"][0] - 0.06), feet)

    # ---- 1: the switch into the long stance and the cut up across her (A); then up out of it (the library's own way up)
    w1, up1 = paced(A, "right", I1["parts"]), lambda t: AR.end * way_up((t - I1["rise"][0]) / (I1["rise"][1] - I1["rise"][0]))
    f1 = {"left": Foot("left", STAND["left"]).to(*I1["into"]["left"], LONG["left"]).to(*I1["out"]["left"], STAND["left"]),
          "right": Foot("right", STAND["right"]).to(*I1["into"]["right"], LONG["right"]).to(*I1["out"]["right"], STAND["right"])}

    def pose1(t):
        body = A.at(w1(t)) if t <= I1["rise"][0] else AR.at(up1(t))
        feet = {k: f.at(t) for k, f in f1.items()}
        p = laid(body, feet, bump(t, 0.04, 0.12, I1["rise"][0], I1["rise"][0] + 0.2))
        p = blend(IDLE, p, ease(t / I1["enter"]))
        return blend(p, IDLE, ease((t - (I1["rise"][1] - 0.2)) / 0.2))
    dur1 = I1["rise"][1]
    m1 = dict(I1, hit=through(pose1, *I1["parts"][1][:2]))
    done("ic_1", m1, pose1, dur1, extra={"at": hh(fingers_at(pose1(m1["hit"])))})
    cut1 = pose1(I1["cancel"])

    # ---- 2: the cut back, level, out to her right (B), from the first's cancel pose: her feet turn where they stand
    w2, up2 = paced(B, "right", I2["parts"]), lambda t: BR.end * way_up((t - I2["rise"][0]) / (I2["rise"][1] - I2["rise"][0]))
    f2 = {s_: Foot(s_, LONG[s_]).to(*I2["turn"], LONG_B[s_]).to(*I2["out"][s_], STAND[s_]) for s_ in SIDES}

    def pose2(t):
        body = B.at(w2(t)) if t <= I2["rise"][0] else BR.at(up2(t))
        feet = {k: f.at(t) for k, f in f2.items()}
        p = laid(body, feet, bump(t, -0.2, -0.1, I2["rise"][0], I2["rise"][0] + 0.2))
        p = blend(cut1, p, ease(t / I2["enter"]))
        return blend(p, IDLE, ease((t - (I2["rise"][1] - 0.2)) / 0.2))
    dur2 = I2["rise"][1]
    m2 = dict(I2, hit=through(pose2, *I2["parts"][1][:2]))
    done("ic_2", m2, pose2, dur2, extra={"at": hh(fingers_at(pose2(m2["hit"])))})
    cut2 = pose2(I2["cancel"])

    # ---- 3: her hand up behind her and down through the line (the library's chop), from the second's cancel pose
    w3 = paced(CH, "right", I3["parts"])
    f3 = {s_: Foot(s_, LONG_B[s_]).to(*I3["turn"], LONG_C[s_]).to(*I3["out"][s_], STAND[s_]) for s_ in SIDES}
    held3 = {}

    def chop(t):
        feet = {k: f.at(t) for k, f in f3.items()}
        return laid(CH.at(w3(t)), feet, bump(t, -0.2, -0.1, I3["rise"][0], I3["rise"][0] + 0.2))

    def pose3(t):
        if t <= I3["rise"][0]:
            p = chop(t)
        else:
            held3.setdefault("p", chop(I3["rise"][0]))
            p = rise(held3["p"], t, I3, {k: f.at(t) for k, f in f3.items()})
            p = reached(p, 1.0 - ease((t - I3["rise"][0]) / 0.2))
        return blend(cut2, p, ease(t / I3["enter"]))
    dur3 = I3["rise"][1]
    m3 = dict(I3, hit=through(pose3, *I3["parts"][1][:2]))
    done("ic_3", m3, pose3, dur3, extra={"at": hh(fingers_at(pose3(m3["hit"])))})
    cut3 = pose3(I3["cancel"])

    # ---- 4: the sweep (the heavy combo's first cut, left for right: her left hand), from the third's cancel pose.
    # Coiled round to her left where she stands; her left hand swept level right round before her to her right as her
    # feet switch under her (her back foot swung through); held; then up out of it
    w4 = paced(HV, "left", I4["parts"])
    f4 = {s_: Foot(s_, LONG_C[s_]).to(*I4["turn"], COIL[s_]).to(*I4["switch"][s_], LAST[s_]).to(*I4["out"][s_], STAND[s_])
          for s_ in SIDES}
    held4 = {}

    def sweep(t):
        feet = {k: f.at(t) for k, f in f4.items()}
        return laid(HV.at(w4(t)), feet, 1.0 - ease(t / 0.12), bump(t, 0.0, 0.12, I4["rise"][0], I4["rise"][0] + 0.2))

    def pose4(t):
        if t <= I4["rise"][0]:
            p = sweep(t)
        else:
            held4.setdefault("p", sweep(I4["rise"][0]))
            p = rise(held4["p"], t, I4, {k: f.at(t) for k, f in f4.items()})
            p = reached(p, 0.0, 1.0 - ease((t - I4["rise"][0]) / 0.2))
        return blend(cut3, p, ease(t / I4["enter"]))
    dur4 = I4["rise"][1]

    # where her left hand is through the sweep, round her root: its ends are where it turns a tenth as fast as at its fastest
    ts = [i / 240 for i in range(int(dur4 * 240) + 1)]
    tips = [fingers_at(pose4(t), "left") for t in ts]
    bear = np.unwrap(np.radians([bearing(v) for v in tips]))
    rate = np.abs(np.gradient(bear, 1 / 240))
    i0, i1 = int(I4["parts"][1][0] * 240), int(I4["parts"][1][1] * 240)
    top = int(np.argmax(rate[i0:i1])) + i0
    a = top
    while a > 0 and rate[a] > 0.1 * rate[top]:
        a -= 1
    b = top
    while b < len(ts) - 1 and rate[b] > 0.1 * rate[top]:
        b += 1
    ahead = math.radians(round(math.degrees(bear[top]) / 360.0) * 360.0)
    mid = min(range(a, b + 1), key=lambda i: abs(bear[i] - ahead))
    reach = [math.hypot(tips[i][0], tips[i][2]) for i in range(a, b + 1)]
    high = [tips[i][1] for i in range(a, b + 1)]
    arc = [round(math.degrees(bear[a] - ahead), 1), round(math.degrees(bear[b] - ahead), 1)]
    # when her hand is over each end of the arc the thorns come up over (it goes round from her left to her right)
    over = lambda deg: next(ts[i] for i in range(a, b + 1) if math.degrees(bear[i] - ahead) <= deg)
    thorns = [round(over(THORNS), 3), round(over(-THORNS), 3)]
    m4 = dict(I4, hit=round(ts[mid], 3))
    extra = {"at": hh(tips[mid]), "sweep": [round(ts[a], 3), round(ts[b], 3)], "arc": arc,
             "reach": round(float(np.mean(reach)) / HH, 3), "height": round(float(np.mean(high)) / HH, 3),
             "thorns": thorns, "thornsArc": [THORNS, -THORNS],
             "beats": {"sweep": round(ts[a], 3), "thorns": thorns[0]}}
    done("ic_4", m4, pose4, dur4, hand="L", extra=extra)
    print(f"   the sweep: her left hand goes round from {arc[0]:+.0f} to {arc[1]:+.0f} degrees ({ts[a]:.3f} to {ts[b]:.3f} s), "
          f"ahead at {ts[mid]:.3f} s; {np.mean(reach):.2f} m out, {np.mean(high):.2f} m up; over the thorns' arc "
          f"({THORNS:+.0f} to {-THORNS:+.0f}) from {thorns[0]:.3f} to {thorns[1]:.3f} s")
    return clips, marks, notes


# ---------------------------------------------------------------- writing it

def main():
    clips, marks, notes = build()
    anim = {"fps": FPS, "forwardYaw": 3.1416, "hipsBone": "J_Bip_C_Hips", "hipsUnit": "hipsHeight",
            "clips": {name: mc.baked(frames, loop) for name, (frames, loop) in clips.items()}}
    for c in anim["clips"].values():            # (to three places: a quaternion's part to 0.0005, under a tenth of a degree)
        c["tracks"] = {b: [round(x, 3) + 0.0 for x in v] for b, v in c["tracks"].items()}
        c["hips"] = [round(x, 3) + 0.0 for x in c["hips"]]
    casts = {"fps": FPS, "clips": marks}
    head = ("// ice-casts-anim.js: written by tools/make-ice-casts-anim.py; do not edit by hand.\n"
            "// Her ice combo in the VFX gym (vfx-gym.html), for VRoid bones: the library's sword moves (Quaternius, CC0),\n"
            "// posed again for her (her hand the blade; the sweep, ic_4, with her left) and cut to a fight's pace. Hips\n"
            "// path in hips heights.\n"
            "// ICE_CASTS: how long each beat is (dur), when the ice leaves her hand (hit), which hand, when the next beat\n"
            "// may begin (cancel) or she may act again (again), where her fingers are as it leaves (at: her left, up, ahead\n"
            "// from where she stood, hips heights). The sweep (ic_4) also: when her hand's sweep begins and ends (sweep),\n"
            "// where round her root her hand is then (arc: degrees, 0 ahead, + to her left), how far out and how high it\n"
            "// goes (reach, height: hips heights), when it is over each end of the arc its thorns come up over (thorns;\n"
            "// thornsArc: those ends, degrees), and the beats of her move the page is told (beats: sweep, thorns).\n"
            + "\n".join(notes) + "\n")
    path = os.path.join(REPO, "ice-casts-anim.js")
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(head + "export const CHARACTER_ANIM = " + json.dumps(anim, separators=(",", ":")) + ";\n"
                 + "export const ICE_CASTS = " + json.dumps(casts, separators=(",", ":")) + ";\n")
    print(f"wrote {path} ({os.path.getsize(path) // 1024} KB)")


if __name__ == "__main__":
    main()
