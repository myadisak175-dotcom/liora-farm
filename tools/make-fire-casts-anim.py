#!/usr/bin/env python3
"""Make her fire casts for the VFX gym (vfx-gym.html, 🔥 ไฟ) into fire-casts-anim.js: how her body goes when she casts
the fire's skills. Asked for on 5 Dec 2026 ("อยาก ทำ อนิเมชั่น จังหวะ การร่าย สกิล ให้ ดู แอคชั่น หลากหลาย อลังการ"); she
chose a body language of its own for each element, fire first (fierce, heavy, a fighter's: palms, a stomp, a leap and
a blow down), moves that may leave the ground, and the library's moves first, Mixamo's where it has none:

  fc_q1   <- the library's Punch_Jab        เร็ว, the first beat: a palm struck out with her left hand, quick
  fc_q2   <- the library's Punch_Cross      เร็ว, the second: her right palm, her hips turned into it
  fc_q3   <- no capture: made here         เร็ว, the third and heavy beat (7 Dec 2026, after two clips she sent): a
              after her clips               step in, a spin on her left foot with her right knee up, down side on
                                            with her hands gathered, a long lunge and both palms driven out at
                                            what she casts at; held, she steps up and stands two strides on (her
                                            root goes with her: `path`) (made first from the library's Melee_Hook)
  fc_v    <- Punch_Jab and Punch_Cross       รัว 5: down into a wide stance, palms struck out in turn (left, right,
              (their guard and their         left, right), one on each shot of the kit's volley, and both palms
              strikes, laid again here)      together on the fifth; her body turns into each
  fc_c    <- no capture: made here           ชาร์จ, the meteor: down low, a leap up under the meteor as it forms over
              (her legs on landing: the      her, both hands up to it, drawn back behind her head at the top and the
              library's NinjaJump_Land)      meteor hurled down at what she casts at; she comes down hard into a deep
                                             crouch and stands

Each is timed to the fire kit's own (vfx-fireball.js): the quick orb leaves 0.24 s after it is begun, the volley's
five 0.18 + 0.19 i s, the meteor 0.96 s. Her hand is out as it leaves (FIRE_CASTS: `hit`), and where her palm is then
is written beside it (`at`), so the page can make the orb there.

What is kept of each library move: its arms, back, head, the turn of its hips, its timing within each part. What is
made again (README, "The animation standard"; the magic combo's own kit, tools/make-magic-combo-anim.py, is used):

  - Her standing pose is the base: each move begins in it (or in the pose the beat before leaves her in, at its
    `cancel`), and ends in it. Her feet are where the clip has them, from where hers stand, and her legs are laid on
    them by two-bone IK; a foot that steps is lifted on its way, never slid.
  - Palms. The library's are fists (a boxer's): her hand is opened, flat and spread, and bent back at the wrist, so
    what she strikes with is the heel of her palm, the orb in front of it. Her other hand is half open in her guard.
  - Aim. A strike is turned about her shoulder until her palm goes straight out at what she casts at, at the height of
    her shoulder (the jab's own goes out a little across her; the hook's goes in low, at a body).
  - Pace. Each part is played at a fight's pace (its warp, below); the strikes snap out and hold a moment (2 to 6
    frames) before they come back.
  - Her head stays on what she casts at.

FIRE_CASTS says, for each clip: how long it is (`dur`); when each cast leaves her hand (`hit`: one time, or the
volley's five); which hand (`hand`: L, R, B both); when the next may begin (`cancel`) or she may act again (`again`);
where her palm is as it leaves (`at`: [her left, up, ahead] from her root, in hips heights; the volley's: one for
each shot); for the meteor, how high she is off the ground (`lift`, hips heights, per frame: it is in her hips
already; the page may use it for the camera). Times are seconds at the pace the clip is made. Usage (from the repo
folder; needs numpy; nothing but the library is needed):

  python3 tools/make-fire-casts-anim.py
"""
import importlib.util
import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from vrma_pose import LIB, REPO, quat_of, rx, ry, rz, slerp_m, two_bone, unit  # noqa: E402


def _tool(name, file):
    spec = importlib.util.spec_from_file_location(name, os.path.join(HERE, file))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


mc = _tool("magic_combo", "make-magic-combo-anim.py")     # the magic combo's kit: poses, blends, feet, baking
mj = mc.mj
sk, HH, FPS = mc.sk, mc.HH, mc.FPS
SIDES = mc.SIDES
Pose, blend, settle, feet_of, foot_turned = mc.Pose, mc.blend, mc.settle, mc.feet_of, mc.foot_turned
look_ahead, lean, open_hands, bump, mono = mc.look_ahead, mc.lean, mc.open_hands, mc.bump, mc.mono
IDLE_TOE, GROUND, ease, about = mc.IDLE_TOE, mc.GROUND, mc.ease, mc.about
# her standing pose with her legs laid on her feet as every other frame's are: the library's idle has its thighs turned
# about their own length a little otherwise than a knee laid by IK has them (a 40 degree turn in one frame, where a move
# begins from it or ends in it, if it is not laid so too)
_STAND = {s: (mj.IDLE_P[f"{s}Toes"].copy(), mj.IDLE_R[f"{s}Foot"], None) for s in SIDES}
IDLE = Pose(*settle(Pose(mc.IDLE.L, mc.IDLE.hips, _STAND)), _STAND)
ARM = ("Shoulder", "UpperArm", "LowerArm", "Hand")


def move(m, source, before=None, after=None):
    """The magic combo's move (a pose at the move's own time: the pose before it blended out over `enter`, the source
    at its warped time, out into her standing pose over `leave`), into and out of her standing pose as laid here."""
    warp = mono(m["warp"])
    leave = m.get("leave")

    def pose(t):
        p = source(warp(t), t)
        if before is not None:
            p = blend(before, p, ease(t / m["enter"]))
        if after:
            p = after(p, t)
        return blend(p, IDLE, ease((t - leave[0]) / (leave[1] - leave[0]))) if leave else p
    return pose
FINGERS = mc.FINGERS

# ---- the kit's own times (vfx-fireball.js): s from the press to an orb leaving
KIT = dict(quick=0.24, volley=[0.18 + 0.19 * i for i in range(5)], meteor=0.96)

# ---- the three beats of the quick cast: (her time s, the clip's time s) points the warp goes through; her marks (s)
# (Punch_Jab: in its guard to 0.13, out by 0.20, held to 0.30, back by 0.63. Punch_Cross: out 0.17 to 0.27, held to 0.50)
Q1 = dict(src="Punch_Jab", warp=[(0, 0.10), (0.11, 0.135), (0.20, 0.20), (0.30, 0.27), (0.50, 0.50), (0.80, 0.80)],
          enter=0.12, leave=(0.42, 0.80), hit=0.20, cancel=0.30, hand="L")
Q2 = dict(src="Punch_Cross", warp=[(0, 0.12), (0.10, 0.19), (0.20, 0.27), (0.32, 0.40), (0.55, 0.70), (0.82, 0.95)],
          enter=0.10, leave=(0.44, 0.82), hit=0.20, cancel=0.30, hand="R")
# the heavy beat (7 Dec 2026, after two clips she sent: an anime girl's fire push, "ทำ ท่า animation ท่านี้ ให้ หน่อย จะใส่
# คอมโบ", then a woman doing the move whole, "รู้สึกจะ ผิดนะ ต้องแนวๆ นี้"; she chose it for the third beat, the move alone for
# now, the kit's orb leaving her palms as she pushes). No capture: key poses after the second clip. Out of the second
# beat's palm she steps in on her left foot and spins on it to her left, three quarters of a turn, her right knee drawn
# up high and her arms in close; comes down side on to what she casts at (it on her left), her hands gathered before
# her chest as if a ball were between them, her right over it and her left under it; then strides out at it on her left
# foot into a long low lunge, turning on into it, and drives both palms out at it together, her back leg long; held a
# moment; her back foot steps up and she stands, two strides on from where she began (her root goes with her:
# FIRE_CASTS' `path`).
# Times (s from the press): her left foot stepped in, the spin a quarter, half and three quarters round, down side on,
# gathered, her left foot striding out, her palms out (the orb leaves), pushed through, her back foot lifting, down,
# standing
T3 = dict(step=0.12, spin1=0.21, spin2=0.275, spin3=0.345, land=0.41, gather=0.49, ready=0.59, hit=0.68, through=0.78,
          lift=0.86, down=1.00, stand=1.28)
T3_FX = round(T3["hit"] - KIT["quick"], 3)    # the kit's orb begun so that it leaves as her palms do
T3_CANCEL = 0.98         # the next beat may begin (her back foot about down where she stands)
T3_PIVOT = (0.10, 0.38)  # the ball of her left foot as she spins on it (m: her left, ahead)
T3_LAND = (0.10, 0.07)   # and of her right as she comes down side on
T3_LUNGE = (0.20, 0.78)  # and of her left as she lunges
T3_SPIN = dict(step=30.0, spin1=100.0, spin2=182.0, spin3=246.0, land=270.0)   # degrees her hips are turned (+: to her left)
T3_PUSH = 0.43           # m ahead of her upper chest her palms are driven out
T3_ORB = 0.13            # m round the fire her hands hold (none is drawn there yet: the kit's orb leaves her palms)
GUARD_HAND = 0.35        # how open her hand is while it waits in her guard (0 as it hangs, 1 flat)
Q_TWIST = 22.0           # degrees more her shoulders turn into a strike than the boxer's do
PALM = 72.0              # degrees her striking hand is bent back at the wrist (the heel of her palm out)
STRIKE_UP = 0.05         # her palm goes out this far (m) under the height of her shoulder

# ---- รัว 5: a hop into a wide stance, then a palm on each of the kit's shots (L R L R, both together on the fifth)
V_HANDS = ("left", "right", "left", "right", "both")
V_STANCE = {"left": (0.25, 0.13, 2.0), "right": (-0.28, -0.18, -52.0)}   # the balls of her feet (m, her left / ahead), degrees
V_HOP = (0.02, 0.12)     # s: her feet off the ground and down again in the wide stance
V_LOW = 0.085            # m her hips go down in the stance (0.115 as she lands in it)
V_OUT, V_HOLD, V_BACK = 0.09, 0.03, 0.13       # s a palm takes to go out, is held out, comes back
V_TWIST = 0.55           # of the boxer's own turn into each strike
V_TURN = 20.0            # degrees more her shoulders turn into each
V_SPREAD, V_AHEAD = 0.16, 0.10   # m each orb is made out to the side of the palm it leaves from, and ahead of it
V_END = (1.12, 1.60)     # s she goes back into her standing pose
V_AGAIN = 1.24
V_LEAN = 9.0             # degrees she leans into the double palm

# ---- ชาร์จ, the meteor: down, up off the ground, a hang at the top, the hurl, a hard dive down, the landing (s from
# the press). Asked again the same day, with Mixamo's "Jumping Down 4" sent for its landing: "ตอนโดด ชาจ อยากให้ ค้าง อยู่ใน
# อากาศ นิดนิด แล้ว ลง แบบมีแรงที่โมเมนตัมเลย"
C = dict(crouch=(0.0, 0.30), drive=0.42, top=0.70, hang=0.86, hold=1.02, hit=1.14, drop=1.10)   # drop: she begins to fall
C_FX = round(C["hit"] - KIT["meteor"], 3)   # s after the press the kit's meteor is begun: it leaves as her hands hurl it
C_UP = 0.95              # m her hips go up off the ground at the top (the game's own first jump: about a metre)
G_LIB = 22.0             # m/s² the pull on her, in the library's lengths (the game's 24.8 at 1.75 m)
C_FLOAT = 0.07           # of that pull while she hangs at the top, the meteor over her (the move needs the time there)
C_KICK = 2.4             # m/s she is thrown down as she hurls it
C_HEAVY = 1.5            # times the pull as she comes down after it
C_TRAVEL = (0.30, 0.38, 1.05)   # m ahead of where she left the ground she is at the top, at the hang's end, and down
LAND_SRC = "Jumping_Down_4"     # her Mixamo landing (Adobe's: assets/animations/mixamo, not in the repo)
LAND_AT = dict(touch=1.62, low=1.85, hands=(1.68, 1.84), hold=2.30)   # its own times: toes down, lowest, palms down
LAND = dict(low=0.20, hold=0.44, up=1.02, centre=0.50)    # s after her toes touch: lowest, rising from, standing; her
#                                                           root brought under her feet over `centre`
LAND_LOOK = 52.0         # degrees her head (and a little her chest) is lifted out of the capture's look at its hands
C_AHEAD = 0.55           # m ahead of her palms the meteor is made (the kit grows it out a half metre further, 1 m round:
#                          its back is at her palms as she strikes it, and she is not inside it on her way up)


# ---------------------------------------------------------------- small tools of her own

def world(p):
    return mj.fk(p.L, p.hips)


def aim_arm(p, side, w, drop=STRIKE_UP):
    """Her arm turned about her shoulder (w of the way) so that her hand goes straight out ahead of her (the way her
    root faces), drop under the height of her shoulder."""
    if w <= 1e-4:
        return p
    L = dict(p.L)
    R, P = mj.fk(L, p.hips)
    sh, hand = P[f"{side}UpperArm"], P[f"{side}Hand"]
    v = hand - sh
    reach = float(np.linalg.norm(v))
    want = np.array([0.0, -drop, math.sqrt(max(1e-6, reach * reach - drop * drop))])
    turn = slerp_m(np.eye(3), mj.shortest(unit(v), unit(want)), min(1.0, w))
    ua = f"{side}UpperArm"
    L[ua] = R[sk.parent[ua]].T @ turn @ R[ua]
    return Pose(L, p.hips, p.feet)


def palm(p, side, w, angle=PALM):
    """Her hand bent back at the wrist (w of `angle`) and opened flat: the heel of her palm is what strikes."""
    if w <= 1e-4:
        return p
    L = dict(p.L)
    sgn = 1.0 if side == "left" else -1.0
    L[f"{side}Hand"] = L[f"{side}Hand"] @ rz(math.radians(angle * w) * sgn)
    for b in FINGERS:
        if b.startswith(side):
            L[b] = slerp_m(L[b], np.eye(3), min(1.0, w))
    return Pose(L, p.hips, p.feet)


def twist(p, degrees):
    """Her body above her hips turned about the up axis (+: her right shoulder forward), her hips most of it; her feet
    stay (her legs are laid on them again)."""
    if abs(degrees) < 0.01:
        return p
    L = dict(p.L)
    a = math.radians(degrees)
    L["hips"] = ry(a * 0.5) @ L["hips"]
    for b_, part in (("spine", 0.25), ("chest", 0.25)):
        L[b_] = L[b_] @ ry(a * part)
    return Pose(L, p.hips, p.feet)


# arms laid in the world (her root's frame: her left, up, ahead; the left arm's, the right's mirrored): (upper arm,
# forearm, wrist degrees)
HIKITE = ((0.16, -0.74, -0.66), (-0.12, 0.12, 0.98), 0.0)        # drawn back to her hip, her forearm level, palm up
GUIDE = ((0.14, -0.02, 0.99), (0.02, 0.08, 1.0), 62.0)           # out at what she casts at, her palm to it
READY = ((0.22, -0.74, 0.10), (-0.22, 0.45, 0.86), 24.0)         # held up before her chest


def laid(p, side, arm, w):
    """Her arm taken w of the way to `arm` (laid in the world, as above), her fingers opened as much."""
    if w <= 1e-4:
        return p
    L = dict(p.L)
    s_ = 1.0 if side == "left" else -1.0
    (d, f, wr) = arm
    to = dict(L)
    arm_to(to, p.hips, side, (d[0] * s_, d[1], d[2]), (f[0] * s_, f[1], f[2]), wr)
    for part in ARM:
        b = side + part
        L[b] = slerp_m(L[b], to[b], min(1.0, w))
    return Pose(L, p.hips, p.feet)


def into(p, w, ahead=0.05, down=0.03):
    """Her weight put into a strike: her hips forward over her front foot and a little lower (her feet stay)."""
    if w <= 1e-4:
        return p
    return Pose(p.L, p.hips + np.array([0.0, -down * w, ahead * w]), p.feet)


def guard_hand(p, side, w):
    L = dict(p.L)
    for b in FINGERS:
        if b.startswith(side):
            L[b] = slerp_m(L[b], slerp_m(mj.IDLE_L[b], np.eye(3), GUARD_HAND), w)
    return Pose(L, p.hips, p.feet)


def palm_at(p, side):
    """Where the middle of her palm is: past her wrist, a little way along her hand (m, her root's frame)."""
    R, P = world(p)
    hand = P[f"{side}Hand"]
    mid = P.get(f"{side}MiddleProximal")
    if mid is None:
        mid = hand + R[f"{side}Hand"] @ np.array([0.08 if side == "left" else -0.08, 0.0, 0.0])
    return hand + (mid - hand) * 0.6


class ClipFeet:
    """A library move on her own feet: the balls of her feet go over the ground as the clip's do from where hers stand
    (up off it too, as the clip's step lifts them); her hips keep the clip's place over its feet, their height through
    `height`; her legs are laid on that by IK (settle)."""

    def __init__(self, name, ref=0.0, height=None, sway=1.0):
        self.clip = mj.Clip(os.path.join(LIB, f"{name}.vrma"))
        L, h = self.clip.at(ref)
        R, P = mj.fk(L, h)
        self.toe0 = {s: P[f"{s}Toes"].copy() for s in SIDES}
        self.centre0 = np.mean([P[f"{s}Toes"] for s in SIDES], axis=0)
        self.centre = np.mean([IDLE_TOE[s] for s in SIDES], axis=0)
        self.tip0 = {s: mj.pitch_of(R[f"{s}Foot"], s) for s in SIDES}
        self.yaw0 = {s: mc.yaw_of(P[f"{s}Toes"] - P[f"{s}Foot"]) for s in SIDES}
        self.height = height or (lambda y: y)
        self.sway = sway

    def at(self, s):
        L, h = self.clip.at(s)
        R, P = mj.fk(L, h)
        feet = {}
        for side in SIDES:
            d = P[f"{side}Toes"] - self.toe0[side]
            toe = IDLE_TOE[side] + np.array([d[0], max(0.0, d[1]), d[2]])
            yaw = mc.IDLE_YAW[side] + mc.yaw_of(P[f"{side}Toes"] - P[f"{side}Foot"]) - self.yaw0[side]
            tip = mj.pitch_of(R[f"{side}Foot"], side) - self.tip0[side]
            feet[side] = (toe, foot_turned(side, yaw, max(0.0, tip)), None)
        hips = np.array([self.centre[0] + (h[0] - self.centre0[0]) * self.sway, self.height(float(h[1])),
                         self.centre[2] + (h[2] - self.centre0[2]) * self.sway])
        return Pose(dict(L), hips, feet)


def arm_to(L, hips, side, d, f, wrist):
    """Her arm laid in the world (her root's frame: her left, up, ahead): its upper arm along d, its forearm along f, its
    hand bent back `wrist` degrees (the magic combo's own, for its casts in the air)."""
    sgn = 1.0 if side == "left" else -1.0
    d, f = unit(np.array(d, float)), unit(np.array(f, float))
    e = f - (f @ d) * d
    e = unit(e) if np.linalg.norm(e) > 1e-4 else unit(np.cross(d, np.array([0.0, 0.0, 1.0])) * sgn)
    Ru = np.column_stack([d, np.cross(e, d), e]) if sgn > 0 else np.column_stack([-d, np.cross(d, e), e])
    L[f"{side}Shoulder"] = np.eye(3)
    R, _ = mj.fk(L, hips)
    L[f"{side}UpperArm"] = R[f"{side}Shoulder"].T @ Ru
    L[f"{side}LowerArm"] = ry(-math.acos(max(-1.0, min(1.0, float(f @ d)))) * sgn)
    L[f"{side}Hand"] = rz(math.radians(wrist) * sgn)


def overshoot(u, a=0.1):
    """0 to 1 with ease, running a little past 1 near the end and settling (what arrives runs a little past)."""
    u = min(1.0, max(0.0, u))
    return ease(u) + a * 4.0 * u * u * (1.0 - u)


# the order her body is carried in from one pose to the next (s behind her hips): her back first, then her arms and
# thighs, her forearms and shins a little after them, her hands and feet last
LAG = {}
for _b in sk.node:
    if _b in ("hips", "spine"):
        LAG[_b] = 0.0
    elif _b in ("chest", "upperChest", "neck"):
        LAG[_b] = 0.012
    elif _b == "head":
        LAG[_b] = 0.03
    elif _b.endswith(("Shoulder", "UpperArm", "UpperLeg")):
        LAG[_b] = 0.024
    elif _b.endswith(("LowerArm", "LowerLeg")):
        LAG[_b] = 0.042
    else:
        LAG[_b] = 0.055


class Keys:
    """Key poses at times, her body carried from each to the next by LAG (each bone a little behind the one it hangs
    from) with a little overshoot. keys: [(t, Pose)]. A pose's feet (put on the ground) go as her hips do."""

    def __init__(self, keys, a=0.1):
        self.keys = keys
        self.a = a

    def _seg(self, t):
        ks = self.keys
        if t <= ks[0][0]:
            return 0, 0.0
        for i in range(len(ks) - 1):
            if t < ks[i + 1][0]:
                return i, (t - ks[i][0]) / (ks[i + 1][0] - ks[i][0])
        return len(ks) - 2, 1.0

    def at(self, t):
        i, u = self._seg(t)
        base = blend(self.keys[i][1], self.keys[i + 1][1], ease(u))         # her hips and feet: no lag
        L = {}
        for b in sk.node:
            j, v = self._seg(t - LAG[b])
            a, c = self.keys[j][1].L[b], self.keys[j + 1][1].L[b]
            L[b] = slerp_m(a, c, overshoot(v, self.a))
        return Pose(L, base.hips, base.feet)


class Flow:
    """Key poses carried through as one move (the heavy beat): unlike Keys she stops only at the `stops` (key numbers:
    the top of her wind-up, her palms out, standing), and goes through the other keys without slowing (her way through
    a phrase is a curve through the keys' times that never turns back, eased in and out at its stops); each bone a little
    behind the one it hangs from (LAG), and what arrives at a stop runs a little past and settles. Her hips go along a
    smooth curve through their places; her feet are the caller's (`feet(t)`: each put where it is then)."""

    def __init__(self, keys, stops, feet, a=0.08):
        self.keys, self.feet, self.a = keys, feet, a
        n = len(keys) - 1
        cut = sorted(set([0, n] + list(stops)))
        ts = [k[0] for k in keys]
        self.phrases = []
        for s0, s1 in zip(cut[:-1], cut[1:]):
            t0, t1 = ts[s0], ts[s1]
            pts = [(ease((ts[i] - t0) / (t1 - t0)), float(i - s0)) for i in range(s0, s1 + 1)]
            self.phrases.append((t0, t1, s0, s1, mono(pts)))

    def index(self, t):
        """Where among the keys she is at t: the key before, how far on to the next (0..1), and whether that one is a stop."""
        if t <= self.keys[0][0]:
            return 0, 0.0, False
        for t0, t1, s0, s1, f in self.phrases:
            if t < t1:
                x = s0 + f(ease((t - t0) / (t1 - t0)))
                i = min(int(math.floor(x)), s1 - 1)
                return i, min(1.0, max(0.0, x - i)), i + 1 == s1
        return len(self.keys) - 2, 1.0, True

    def hips_at(self, t):
        """Where her hips are at t: a Catmull-Rom curve through their places at the keys."""
        ks = self.keys
        i, u, _ = self.index(t)
        P = [k[1].hips for k in ks]
        p0, p1, p2, p3 = P[max(0, i - 1)], P[i], P[i + 1], P[min(len(P) - 1, i + 2)]
        return 0.5 * ((2 * p1) + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u
                      + (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u)

    def at(self, t):
        ks = self.keys
        hips = self.hips_at(t)
        L = {}
        for b in sk.node:
            j, v, stop = self.index(t - LAG[b])
            if stop:
                v = v + self.a * 4.0 * v * v * (1.0 - v)
            L[b] = slerp_m(ks[j][1].L[b], ks[j + 1][1].L[b], v)
        return Pose(L, hips, self.feet(t))


# ---- posing the heavy beat (key poses after her clip: no capture)

def _yaw(Rm):
    f = Rm @ np.array([0.0, 0.0, 1.0])
    return math.degrees(math.atan2(f[0], f[2]))


IDLE_HIPS_YAW = _yaw(mj.fk(IDLE.L, IDLE.hips)[0]["hips"])     # (her standing pose's hips face a little to her right)
UPPER_ARM = float(np.linalg.norm(sk.offset["leftLowerArm"]))
ARM_FOLD = 0.2           # m her wrist stays from her shoulder at the nearest (her elbow bent about 150 degrees)
FOREARM = float(np.linalg.norm(sk.offset["leftHand"]))


def facing(yaw):
    """The way she faces at yaw degrees (0 ahead, +: to her left), and her left then (her root's frame)."""
    a = math.radians(yaw)
    return np.array([math.sin(a), 0.0, math.cos(a)]), np.array([math.cos(a), 0.0, -math.sin(a)])


def turned(hips, hips_yaw, chest_yaw, lean_deg=0.0, hands=0.0):
    """Her standing pose turned: her hips at `hips` (m, her root's frame) facing hips_yaw degrees (0: at what she casts
    at), her back taking her shoulders on round to chest_yaw (her spine, chest and upper chest in turn), all of her
    leaned forward lean_deg, her hands opened `hands` (0 as they hang, 1 flat and spread)."""
    L = dict(IDLE.L)
    L["hips"] = ry(math.radians(hips_yaw - IDLE_HIPS_YAW)) @ IDLE.L["hips"]
    for b_, part in (("spine", 0.3), ("chest", 0.3), ("upperChest", 0.4)):
        L[b_] = L[b_] @ ry(math.radians((chest_yaw - hips_yaw) * part))
    p = Pose(L, np.array(hips, float), {})
    p = lean(p, lean_deg) if lean_deg else p
    return open_hands(p, hands, hands)


def arm_at(p, side, wrist, elbow, wrist_deg):
    """Her arm laid so that her wrist is at `wrist` (m, her root's frame), her elbow bent out toward `elbow` (a way),
    her hand bent back wrist_deg degrees. As arm_to, but the way her elbow bends is the `elbow` asked for, not read off
    her forearm: near straight (a push) her upper arm's turn about itself stays put."""
    _, P = world(p)
    sh, wrist = P[f"{side}UpperArm"], np.asarray(wrist, float)
    v = wrist - sh
    if np.linalg.norm(v) < ARM_FOLD:                 # (never folded right up: there her elbow would swing about)
        wrist = sh + unit(v) * ARM_FOLD
    pole = unit(np.asarray(elbow, float))
    at_elbow, _ = two_bone(sh, wrist, UPPER_ARM, FOREARM, pole)
    d, f = unit(at_elbow - sh), unit(wrist - at_elbow)
    # the way her forearm bends from her upper arm: its own, while her elbow is bent well (folded up, where her elbow
    # points is along her upper arm and says nothing); away from where her elbow points, as her arm comes straight
    bent = f - d * float(f @ d)
    away = d * float(pole @ d) - pole
    w = min(1.0, float(np.linalg.norm(bent)) / 0.35)
    e = (unit(bent) * w if w > 1e-4 else 0.0) + (unit(away) * (1.0 - w) if np.linalg.norm(away) > 1e-4 else 0.0)
    e = unit(e)
    sgn = 1.0 if side == "left" else -1.0
    Ru = np.column_stack([d, np.cross(e, d), e]) if sgn > 0 else np.column_stack([-d, np.cross(d, e), e])
    L = dict(p.L)
    L[f"{side}Shoulder"] = np.eye(3)
    R, _ = mj.fk(L, p.hips)
    L[f"{side}UpperArm"] = R[f"{side}Shoulder"].T @ Ru
    L[f"{side}LowerArm"] = ry(-math.acos(max(-1.0, min(1.0, float(f @ d)))) * sgn)
    L[f"{side}Hand"] = rz(math.radians(wrist_deg) * sgn)
    return Pose(L, p.hips, p.feet)


PALM_IN = 0.6 * float(np.linalg.norm(sk.offset["leftMiddleProximal"]))     # (palm_at: wrist to the middle of her palm)
FOREARM_TWIST = 0.7      # of the turn of her hand about her forearm that her forearm takes (the rest, her wrist)


def hand_at(p, side, at, facing_, fingers, elbow):
    """Her arm laid so that the middle of her palm is at `at` (m, her root's frame), her palm facing `facing_` and her
    fingers pointing along `fingers` (ways; the fingers' only as far as they lie across the palm), her elbow bent out
    toward `elbow`. Her forearm takes most of the turn of her hand about it (as a forearm turns), her wrist the rest."""
    n = unit(np.asarray(facing_, float))
    g = np.asarray(fingers, float)
    g = unit(g - (g @ n) * n)
    wrist = np.asarray(at, float) - g * PALM_IN
    p = arm_at(p, side, wrist, elbow, 0.0)
    L = dict(p.L)
    R, _ = mj.fk(L, p.hips)
    x = g if side == "left" else -g                                   # (her hand's own length: its fingers' way, for
    Rh = np.column_stack([x, -n, np.cross(x, -n)])                    # the left; the right's runs back to her wrist)
    q = quat_of(R[f"{side}LowerArm"].T @ Rh)
    phi = 2.0 * math.atan2(q[0], q[3]) if q[3] >= 0 else 2.0 * math.atan2(-q[0], -q[3])   # (its turn about her forearm)
    Rf = R[f"{side}LowerArm"] @ rx(phi * FOREARM_TWIST)
    L[f"{side}LowerArm"] = R[f"{side}UpperArm"].T @ Rf
    L[f"{side}Hand"] = Rf.T @ Rh
    return Pose(L, p.hips, p.feet)


def arm_parts(p, side):
    """Her arm as it is in p, in the parts it is laid by again (arm_from): where her wrist is, the way her elbow points,
    how far her hand is turned about her forearm laid without a twist (phi, degrees on from palm down as in her rest
    pose) and the rest of its turn there (swing). Two of these blended part by part turn her forearm the way a forearm
    turns, through palm in or palm down, and never the long way round (a hand's turn blended whole in the world went
    round the back of her wrist, and her forearm spun)."""
    R, P = world(p)
    sh, el, wr = P[f"{side}UpperArm"], P[f"{side}LowerArm"], P[f"{side}Hand"]
    d = unit(wr - sh)
    e = unit(el - sh - d * float((el - sh) @ d))
    R0, _ = world(arm_at(p, side, wr, e, 0.0))
    rel = R0[f"{side}LowerArm"].T @ R[f"{side}Hand"]
    q = quat_of(rel)
    q = q if q[3] >= 0 else -q
    phi = 2.0 * math.atan2(q[0], q[3])
    return wr, e, phi, rx(phi).T @ rel


def arm_from(p, side, wrist, elbow, phi, swing):
    """Her arm laid from its parts (arm_parts): her forearm takes most of the twist, her wrist the rest."""
    p = arm_at(p, side, wrist, elbow, 0.0)
    L = dict(p.L)
    R, _ = mj.fk(L, p.hips)
    Rf = R[f"{side}LowerArm"] @ rx(phi * FOREARM_TWIST)
    L[f"{side}LowerArm"] = R[f"{side}UpperArm"].T @ Rf
    L[f"{side}Hand"] = rx(phi * (1.0 - FOREARM_TWIST)) @ swing
    return Pose(L, p.hips, p.feet)


def lift_of(t, off, top, hold, g=G_LIB, float_=C_FLOAT, up=C_UP, kick=C_KICK, heavy=C_HEAVY, floor=0.0):
    """How high (m) her hips are over where they were as her toes left the ground (`off`): up under the game's pull to
    `up` at `top`, hung there under a little of it until `hold` (the meteor over her), then thrown down by `kick` m/s
    as she hurls it and pulled down `heavy` times as hard, no lower than `floor` (under 0: her legs reach down further
    than they were as she left)."""
    v0 = g * (top - off)
    up_ = v0 * (top - off) - 0.5 * g * (top - off) ** 2
    k = up / up_
    if t <= off:
        return 0.0
    if t <= top:
        s = t - off
        return k * (v0 * s - 0.5 * g * s * s)
    gh = g * float_ * k
    if t <= hold:
        s = t - top
        return up - 0.5 * gh * s * s
    yh, vh = up - 0.5 * gh * (hold - top) ** 2, -gh * (hold - top)
    s = t - hold
    # (the kick comes on over a tenth of a second: no step in how fast she goes)
    kick_s = kick * (s - 0.1 + 0.1 * math.exp(-s / 0.1) - 0.0) if s > 0 else 0.0
    return max(floor, yh + vh * s - kick_s - 0.5 * g * k * heavy * s * s)


class Joined:
    """Two library moves one after the other, made to follow each other (the second's time begins at the first's
    end; it begins where the first ends, on the same ground: its feet and hips are measured from the first's start)."""

    def __init__(self, a, b, **kw):
        self.a, self.b = ClipFeet(a, **kw), ClipFeet(b, **kw)
        self.split = float(self.a.clip.times[-1])
        for k in ("toe0", "centre0", "tip0", "yaw0"):
            setattr(self.b, k, getattr(self.a, k))

    def at(self, s):
        return self.a.at(s) if s <= self.split else self.b.at(s - self.split)


# ---------------------------------------------------------------- the moves

def build():
    clips, marks, notes = {}, {}, []

    def done(name, m, pose, dur=None, extra=None):
        settle.short = 0.0
        dur = dur or m["leave"][1]
        frames = mc.frames_of(pose, dur)
        clips[name] = (frames, False)
        mk = {"dur": round(dur, 4), "hand": m["hand"]}
        for k in ("hit", "cancel", "again", "fx"):
            if k in m:
                mk[k] = m[k]
        if extra:
            mk.update(extra)
        marks[name] = mk
        low = min(h[1] for _, h in frames)
        hit = m["hit"] if isinstance(m["hit"], (int, float)) else ", ".join(f"{x:.2f}" for x in m["hit"])
        notes.append(f"//   {name:<7} {dur:.2f} s: the cast leaves her {dict(R='right hand', L='left hand', B='hands', LR='hands in turn')[m['hand']]} "
                     f"at {hit} s" + (f", the next beat from {m['cancel']:.2f} s" if "cancel" in m else "")
                     + (f", she may act again from {m['again']:.2f} s" if "again" in m else ""))
        print(f"{name}: {dur:.2f} s, {len(frames)} frames; hips lowest {low:.3f} (standing {mj.IDLE_HIPS[1]:.3f}); "
              f"feet short of where they are put by {settle.short * 1000:.0f} mm at most")
        return frames

    def at_of(pose, t, side):
        q = palm_at(pose(t), side)
        return [round(float(q[0]) / HH, 4), round(float(q[1]) / HH, 4), round(float(q[2]) / HH, 4)]

    # ---- เร็ว 1: her left palm. The jab out of her standing pose (her hands come up into its guard as it goes)
    s1 = ClipFeet(Q1["src"])
    strike1 = lambda t: bump(t, 0.10, 0.17, 0.34, 0.52)

    def pose1(s, t):
        k = strike1(t)
        p = into(twist(s1.at(s), -Q_TWIST * k), k)                     # (her left shoulder and her weight into it)
        p = laid(p, "left", HIKITE, bump(t, -0.01, 0.06, 0.07, 0.16))  # her left up from her side to her hip, and out
        p = laid(p, "right", HIKITE, bump(t, 0.0, 0.12, 0.40, 0.70))   # her right drawn back to her hip as she strikes
        p = palm(aim_arm(p, "left", k), "left", k)
        return look_ahead(p)
    p1 = move(Q1, pose1, IDLE)
    done("fc_q1", Q1, p1, extra={"at": at_of(p1, Q1["hit"], "left")})
    cut1 = p1(Q1["cancel"])

    # ---- เร็ว 2: her right palm, out of the first's cancel pose (her left drawn back into her guard as it goes)
    s2 = ClipFeet(Q2["src"])
    strike2 = lambda t: bump(t, 0.08, 0.16, 0.36, 0.54)

    def pose2(s, t):
        k = strike2(t)
        p = into(twist(s2.at(s), Q_TWIST * 0.6 * k), k)                # (the cross turns her a good way already)
        p = laid(p, "right", HIKITE, bump(t, -0.2, -0.1, 0.06, 0.15))  # her right out from her hip (not up to her chin)
        p = laid(p, "left", HIKITE, bump(t, 0.04, 0.16, 0.42, 0.72))   # her left drawn back to her hip as the right goes
        p = palm(aim_arm(p, "right", k), "right", k)
        return look_ahead(p)
    p2 = move(Q2, pose2, cut1)
    done("fc_q2", Q2, p2, extra={"at": at_of(p2, Q2["hit"], "right")})
    cut2 = p2(Q2["cancel"])

    # ---- เร็ว 3: the heavy beat, after her second clip. Key poses in the world as it stood at the press (her root's frame
    # then), carried through as one move (Flow); her feet put where they are at each moment (feet3), her raised foot
    # carried round with her hips as she spins; her hands laid on their own way every frame (hands3); her root goes on
    # after her (`path`), so that she stands two strides on from where she began
    T = T3
    U = np.array([0.0, 1.0, 0.0])
    f2 = feet_of(cut2)
    rt = np.array([f2["right"][0][0], GROUND, f2["right"][0][2]])     # (the balls of her feet as the second beat left them)
    lt = np.array([f2["left"][0][0], GROUND, f2["left"][0][2]])
    yaw2 = {s: mc.foot_yaw(s, f2[s][1]) for s in SIDES}
    tip2 = {s: max(0.0, mj.pitch_of(f2[s][1], s)) for s in SIDES}
    pivot = np.array([T3_PIVOT[0], GROUND, T3_PIVOT[1]])
    land = np.array([T3_LAND[0], GROUND, T3_LAND[1]])
    lunge = np.array([T3_LUNGE[0], GROUND, T3_LUNGE[1]])
    on = lunge - IDLE_TOE["left"]
    on[1] = 0.0                                                       # (how far on she stands at the end)
    rt_end = IDLE_TOE["right"] + on

    def chest_of(p):
        R, P = world(p)
        return R["upperChest"], P["upperChest"]

    def grip(p, side, at, facing_, fingers, elbow):
        """A hand laid as her chest carries it: at, facing, fingers and elbow given as (ahead, her left, up) of her
        upper chest as it faces."""
        C, c = chest_of(p)
        F = unit(np.array([C[0, 2], 0.0, C[2, 2]]))
        Lf = np.array([F[2], 0.0, -F[0]])
        w = lambda v: F * v[0] + Lf * v[1] + U * v[2]
        return hand_at(p, side, c + w(at), w(facing_), w(fingers), w(elbow))

    def tucked(p, out=0.0):
        """Her arms in close as she spins: her hands before her lower ribs, palms in, her elbows out and back (out:
        how far they are still out before her as she steps in, 0..1)."""
        a, d, f = 0.19 + 0.10 * out, -0.17 + 0.10 * out, 0.2 + 0.6 * out
        p = grip(p, "right", (a, -0.12, d), (f, 0.7, -0.3), (0.7, 0.3, 0.4 * out), (-0.5, -0.7, -0.5))
        return grip(p, "left", (a, 0.12, d), (f, -0.7, -0.3), (0.7, -0.3, 0.4 * out), (-0.5, 0.7, -0.5))

    def gathered(p):
        """Her hands before her chest as if a ball were between them: her right over it, palm down, her elbow out; her
        left under it, palm up."""
        p = grip(p, "right", (0.25, -0.02, 0.07), (0.1, 0.0, -0.9), (0.2, 0.8, 0.0), (-0.2, -0.85, 0.3))
        return grip(p, "left", (0.25, 0.03, -0.17), (0.1, -0.4, 0.8), (0.9, 0.2, 0.0), (-0.6, 0.3, -0.7))

    def drawn(p):
        """Her hands drawn in before her chest as she strides, palms out and a little in, fingers up: about to push."""
        p = grip(p, "right", (0.21, -0.07, -0.04), (0.8, 0.6, 0.0), (0.0, -0.2, 1.0), (-0.3, -0.3, -0.9))
        return grip(p, "left", (0.21, 0.07, -0.04), (0.8, -0.6, 0.0), (0.0, 0.2, 1.0), (-0.3, 0.3, -0.9))

    def pushing(p, ahead, apart, up=0.06, spread=0.35, bend=1.0):
        """Both palms driven out together at what she casts at, at the height of her shoulders: palms to it, fingers up
        and a little out (bend: how far her hands are bent back, 1 upright)."""
        _, c = chest_of(p)
        c = np.array([c[0] * 0.3, c[1] + up, c[2] + ahead])
        for side, s_ in (("left", 1.0), ("right", -1.0)):
            p = hand_at(p, side, c + np.array([apart * s_, 0.0, 0.0]), np.array([0.06 * s_, -0.12, 1.0]),
                        np.array([spread * s_, bend, 1.0 - bend]), np.array([0.55 * s_, -1.0, -0.15]))
        return p

    def over(ball, yaw, y):
        """Her hips over the ball of her left foot as she stands on it, facing yaw."""
        F, Lf = facing(yaw)
        return ball - F * 0.06 - Lf * 0.03 + U * (y - GROUND)

    def mix(a, b, w):
        return {k: slerp_m(a.L[k], b.L[k], w) for k in a.L}

    S = T3_SPIN
    # (the second beat's cross has turned her shoulders to her left already: they go on round that way, into the spin)
    k_step = tucked(turned((0.07, 0.83, 0.19), S["step"], S["step"] + 25.0, 8.0, 0.5), out=0.8)
    k_spin1 = tucked(turned(over(pivot, S["spin1"], 0.87), S["spin1"], S["spin1"] + 6.0, 2.0, 0.5))
    k_spin2 = tucked(turned(over(pivot, S["spin2"], 0.885), S["spin2"], S["spin2"] + 3.0, 0.0, 0.5))
    k_spin3 = tucked(turned(over(pivot, S["spin3"], 0.875), S["spin3"], S["spin3"], 1.0, 0.55))
    mid = (pivot + land) / 2
    Fl, _ = facing(S["land"])
    k_land = gathered(turned(mid - Fl * 0.07 + U * (0.80 - GROUND), S["land"], S["land"] - 2.0, 4.0, 0.7))
    k_gather = gathered(turned(mid - Fl * 0.07 + U * (0.77 - GROUND), S["land"], S["land"] - 6.0, 6.0, 0.75))
    k_ready = drawn(turned((0.15, 0.78, 0.36), 315.0, 300.0, 6.0, 0.85))
    k_hit = pushing(turned((0.13, 0.75, 0.43), 354.0, 370.0, 13.0, 1.0), T3_PUSH, 0.05)
    k_through = pushing(turned((0.13, 0.74, 0.45), 356.0, 374.0, 15.0, 1.0), T3_PUSH + 0.03, 0.06)
    k_lift = pushing(turned((0.12, 0.75, 0.44), 355.0, 370.0, 11.0, 0.85), T3_PUSH - 0.03, 0.07, 0.04, 0.4, 0.75)
    stand = Pose(IDLE.L, IDLE.hips + on, {})
    k_down = Pose(mix(k_lift, stand, 0.55), IDLE.hips + on + np.array([0.0, -0.035, -0.02]), {})
    keys = [(0.0, cut2), (T["step"], k_step), (T["spin1"], k_spin1), (T["spin2"], k_spin2), (T["spin3"], k_spin3),
            (T["land"], k_land), (T["gather"], k_gather), (T["ready"], k_ready), (T["hit"], k_hit),
            (T["through"], k_through), (T["lift"], k_lift), (T["down"], k_down), (T["stand"], stand)]
    # her hips' turn at each key, as one number on from the one before (she goes round: more than a whole turn)
    key_yaw = [IDLE_HIPS_YAW + 25.0, S["step"], S["spin1"], S["spin2"], S["spin3"], S["land"], S["land"], 315.0, 354.0,
               356.0, 355.0, 360.0 + IDLE_HIPS_YAW * 0.45, 360.0 + IDLE_HIPS_YAW]

    def yaw_at(t):
        i, u, _ = flow3.index(t)
        return key_yaw[i] + (key_yaw[i + 1] - key_yaw[i]) * u

    def knee_up(t):
        """The ball of her right foot under her knee, drawn up high before her as she spins: carried round with her."""
        th = yaw_at(t)
        F, Lf = facing(th)
        h = flow3.hips_at(t)
        return np.array([h[0], 0.0, h[2]]) + F * 0.30 - Lf * 0.06 + U * 0.32, th

    def feet3(t):
        """Her feet where they are at t (her root's frame at the press)."""
        def put(side, toe, yaw, tip):
            return (np.asarray(toe, float), foot_turned(side, yaw, max(0.0, tip)), None)

        def stepped(a, b, u, lift=0.05):
            """A step from a to b, u of the way: up off the ground before it goes and down onto it after (no foot
            slides along the ground as it leaves it or comes down)."""
            w = (u - 0.12) / 0.76
            w = w * w * (3.0 - 2.0 * w) if 0.0 < w < 1.0 else float(w >= 1.0)
            toe = a + (b - a) * w
            toe[1] = a[1] + (b[1] - a[1]) * u + max(lift, 0.025) * math.sin(math.pi * u)
            return toe
        # her left: a step in onto the ball of it, round on it (its heel a little up), flat as she comes down, the
        # stride out, and turned as she stands
        if t < T["step"]:
            u = ease(t / T["step"])
            left = put("left", stepped(lt, pivot, u), yaw2["left"] + (S["step"] - yaw2["left"]) * u, 0.0)
        elif t < T["land"]:
            left = put("left", pivot, yaw_at(t) - 2.0, 0.38 * bump(t, T["step"], T["step"] + 0.05, T["spin3"], T["land"]))
        elif t < T["gather"] + 0.02:
            left = put("left", pivot, S["land"] - 2.0, 0.0)
        elif t < T["hit"] - 0.04:
            u = ease((t - T["gather"] - 0.02) / (T["hit"] - 0.04 - T["gather"] - 0.02))
            left = put("left", stepped(pivot, lunge, u, 0.07), S["land"] - 2.0 + (355.0 - S["land"] + 2.0) * u, 0.0)
        else:
            u = ease((t - T["down"]) / (T["stand"] - T["down"]))
            left = put("left", lunge, 355.0 + (mc.IDLE_YAW["left"] + 360.0 - 355.0) * u, 0.0)
        # her right: up onto its toes as she steps in, drawn up under her knee and round with her, down side on, turned
        # out as she lunges, and the step up
        off = T["step"] - 0.05                   # (her right foot leaves the ground as her left comes down ahead)
        if t < off:
            u = ease(t / off)
            right = put("right", rt, yaw2["right"] + (-8.0 - yaw2["right"]) * u, tip2["right"] + (0.65 - tip2["right"]) * u)
        elif t < T["spin3"]:
            # (her knee driven up through, as a runner's: on from the ground at no pace, up and round to under her knee)
            k, th = knee_up(t)
            u = ease((t - off) / (T["spin1"] + 0.01 - off))
            toe = rt + (k - rt) * u
            toe[1] += 0.03 * math.sin(math.pi * u)
            right = put("right", toe, -8.0 + (th + 8.0) * u, 0.65 + 0.5 * u)
        elif t < T["land"]:
            k, th = knee_up(t)
            u = ease((t - T["spin3"]) / (T["land"] - T["spin3"]))
            right = put("right", stepped(k, land, u, 0.0), th + (S["land"] - th) * u, 1.15 * (1.0 - u))
        elif t < T["lift"]:
            u = ease((t - T["ready"]) / (T["hit"] - T["ready"]))
            right = put("right", land, S["land"] + 48.0 * u, 0.0)
        else:
            u = ease((t - T["lift"]) / (T["down"] - T["lift"]))
            right = put("right", stepped(land, rt_end, u, 0.06), S["land"] + 48.0 + (mc.IDLE_YAW["right"] + 360.0 - S["land"] - 48.0) * u,
                        0.8 * (1.0 - u) * min(1.0, u * 6.0))       # (its heel up first, as it leaves the ground)
        out = {"left": left, "right": right}
        w = ease(t / 0.10)                       # (out of her feet as the second beat left them, every turn of them)
        if w < 1.0:
            for s in SIDES:
                out[s] = (f2[s][0] + (out[s][0] - f2[s][0]) * w, slerp_m(f2[s][1], out[s][1], w), None)
        return out

    flow3 = Flow(keys, stops=(6, 8, len(keys) - 1), feet=feet3, a=0.08)   # (stops: gathered, the push, standing)
    go = lambda t: on * ease((t - 0.06) / 0.96)                       # (her root's way on from where she stood)

    # her arms at each key, in their parts (arm_parts: her wrist, as her upper chest carries it and as it stands in the
    # world; her elbow's way; her hand's turn about her forearm, and the rest of it). Between the keys her wrists go
    # along a smooth curve, a little behind her body, and her arms are laid on them every frame (laid key by key and
    # turned bone by bone, a hand turned far between two keys swung its forearm round and back): carried round with
    # her as she turns, and from her stride out on, driven straight at what she casts at (carried by her chest still,
    # her palms went past it as her shoulders came through)
    def grip_of(p, side):
        R, P = world(p)
        C, c = R["upperChest"], P["upperChest"]
        wr, e, phi, swing = arm_parts(p, side)
        return (C.T @ (wr - c), C.T @ e), (wr, e), phi, swing

    grips = {s: [grip_of(k[1], s) for k in keys] for s in SIDES}
    ARMS = {b_ for b_ in sk.node if b_.startswith(("left", "right")) and not b_.endswith(("UpperLeg", "LowerLeg", "Foot", "Toes"))}
    HAND_LAG = 0.035

    def along(G, i, u):
        p0, p1, p2, p3 = (G[max(0, min(len(G) - 1, k))][0] for k in (i - 1, i, i + 1, i + 2))
        at = 0.5 * ((2 * p1) + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u
                    + (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u)
        return at, unit(G[i][1] * (1.0 - u) + G[i + 1][1] * u)

    # (her hands turn from gathered straight on to the push: her wrists go by her chest on their way, drawn in, but
    # her hands do not stop turning there, so that her left, under the fire, has all of that time to come round)
    ready_k = [k[0] for k in keys].index(T["ready"])

    def turning(i, u):
        x = i + u
        if ready_k - 1 <= x <= ready_k + 1:
            return ready_k - 1, (x - ready_k + 1) / 2.0, ready_k + 1
        return i, u, i + 1

    def hands3(p, t):
        i, u, stop = flow3.index(t - HAND_LAG)
        if stop:
            u = u + 0.08 * 4.0 * u * u * (1.0 - u)                    # (her hands run a little past where they stop)
        C, c = chest_of(p)
        k = ease((t - HAND_LAG - T["ready"]) / (T["hit"] - T["ready"]))  # (from her chest's to the world's)
        j0, v, j1 = turning(i, u)
        for side in SIDES:
            G = grips[side]
            a1, e1 = along([g[0] for g in G], i, u)
            a2, e2 = along([g[1] for g in G], i, u)
            wrist = (c + C @ a1) * (1.0 - k) + a2 * k
            e = unit((C @ e1) * (1.0 - k) + e2 * k)
            phi = G[j0][2] + (G[j1][2] - G[j0][2]) * v
            p = arm_from(p, side, wrist, e, phi, slerp_m(G[j0][3], G[j1][3], v))
        return p

    def pose3_world(t):
        p = flow3.at(t)
        q = hands3(p, t)
        # (out of the second beat's arms as they were, and at the end into her standing pose's own)
        w = ease(t / 0.10) * (1.0 - ease((t - T["down"]) / (T["stand"] - T["down"])))
        L = dict(p.L)
        for b_ in ARMS:
            L[b_] = slerp_m(p.L[b_], q.L[b_], w)
        # (her eyes on what she casts at as she comes round to it; round the back of her spin her head goes with her)
        look = 50.0 + 130.0 * bump(t, T["step"], T["spin1"], T["spin3"], T["gather"])
        return look_ahead(Pose(*settle(Pose(L, p.hips, p.feet)), p.feet), most=look)

    def pose3(t):
        p, g = pose3_world(t), go(t)
        return Pose(p.L, p.hips - g, {s: (v[0] - g, v[1], v[2]) for s, v in p.feet.items()})

    dur3 = T["stand"] + 0.06
    ph = pose3_world(T["hit"])
    at3 = (palm_at(ph, "left") + palm_at(ph, "right")) / 2 + np.array([0.0, 0.0, 0.12])
    path3 = []
    for i in range(int(round(dur3 * FPS)) + 1):
        g = go(i / FPS)
        path3 += [round(float(g[0]) / HH, 4), round(float(g[2]) / HH, 4)]
    q3 = dict(hand="B", hit=T["hit"], cancel=T3_CANCEL, fx=T3_FX)
    done("fc_q3", q3, pose3, dur=dur3, extra={"at": [round(float(v) / HH, 4) for v in at3], "path": path3})

    # ---- รัว 5: the boxer's guard and its two strikes, laid on a wide stance she hops into; a palm on each shot
    jab, cross = ClipFeet("Punch_Jab"), ClipFeet("Punch_Cross")
    G, JL, CR = jab.at(0.0), jab.at(0.23), cross.at(0.30)
    shots = KIT["volley"]
    TORSO = ("hips", "spine", "chest", "upperChest", "neck", "head")
    LARM, RARM = [f"left{x}" for x in ARM], [f"right{x}" for x in ARM]
    snap = lambda u: (lambda v: v * v * (3.0 - 2.0 * v))(min(1.0, max(0.0, u)))     # out, and stopped

    def ext(t, side):
        e = 0.0
        for c, who in zip(shots, V_HANDS):
            if who in (side, "both"):
                hold, back = (V_HOLD, V_BACK) if who != "both" else (0.09, 0.34)
                e = max(e, snap((t - (c - V_OUT)) / V_OUT) * (1.0 - ease((t - c - hold) / back)))
        return e

    stance = {s: np.array([V_STANCE[s][0], GROUND, V_STANCE[s][1]]) for s in SIDES}
    stance_R = {s: foot_turned(s, V_STANCE[s][2]) for s in SIDES}
    idle_R = {s: mj.IDLE_R[f"{s}Foot"] for s in SIDES}
    centre = np.mean([stance[s] for s in SIDES], axis=0)

    def volley(t):
        eL, eR = ext(t, "left"), ext(t, "right")
        L = dict(G.L)
        for b in TORSO:
            L[b] = slerp_m(slerp_m(G.L[b], JL.L[b], eL * V_TWIST), CR.L[b], eR * V_TWIST / (1.0 + eL))
        for b in LARM:
            L[b] = slerp_m(G.L[b], JL.L[b], eL)
        for b in RARM:
            L[b] = slerp_m(G.L[b], CR.L[b], eR)
        u = (t - V_HOP[0]) / (V_HOP[1] - V_HOP[0])
        w = ease(u)
        hop = 0.045 * math.sin(math.pi * min(1.0, max(0.0, u)))
        feet = {}
        for s in SIDES:
            toe = mj.IDLE_P[f"{s}Toes"] * (1 - w) + stance[s] * w
            toe = np.array([toe[0], GROUND + hop, toe[2]])
            feet[s] = (toe, slerp_m(idle_R[s], stance_R[s], w), None)
        low = V_LOW * ease(u) + 0.03 * bump(t, V_HOP[1] - 0.01, V_HOP[1] + 0.03, V_HOP[1] + 0.05, V_HOP[1] + 0.2)
        both = bump(t, shots[4] - V_OUT, shots[4], shots[4] + 0.09, shots[4] + 0.4)
        hips = np.array([centre[0] * w + mj.IDLE_HIPS[0] * (1 - w), mj.IDLE_HIPS[1] - low + hop * 0.6,
                         mj.IDLE_HIPS[2] + 0.025 * max(eL, eR) + 0.04 * both])
        p = Pose(L, hips, feet)
        p = twist(p, V_TURN * (eR - eL))                                # (her shoulders into each strike)
        p = lean(p, V_LEAN * both)
        for s, e in (("left", eL), ("right", eR)):
            p = laid(p, s, READY, 1.0 - e)                              # (a hand not striking: up before her chest)
            p = palm(aim_arm(p, s, e), s, e)
        return look_ahead(p)

    def pose_v(t):
        p = blend(IDLE, volley(t), ease(t / 0.10))
        return blend(p, IDLE, ease((t - V_END[0]) / (V_END[1] - V_END[0])))

    vm = dict(hand="LR", hit=[round(c, 3) for c in shots], again=V_AGAIN, leave=V_END)
    ats = []                                    # (each orb a little out to the side of the palm it leaves from)
    for c, who in zip(shots, V_HANDS):
        p = pose_v(c)
        q = (palm_at(p, "left") + palm_at(p, "right")) / 2 if who == "both" else palm_at(p, who)
        q = q + np.array([0.0 if who == "both" else V_SPREAD * (1.0 if who == "left" else -1.0), 0.0, V_AHEAD])
        ats.append([round(float(v) / HH, 4) for v in q])
    done("fc_v", vm, pose_v, extra={"at": ats, "hands": [h[0].upper() if h != "both" else "B" for h in V_HANDS]})

    # ---- ชาร์จ: the meteor. On the ground (her feet where she stands); in the air (her legs as posed), hung at the top
    # while she winds up, the hurl; thrown down after it into her Mixamo landing (Jumping Down 4: down hard, both palms
    # on the ground); up into her standing pose. Her root goes forward under her as she flies (FIRE_CASTS: `path`)
    off, top, hang, hold, hit, drop = C["drive"], C["top"], C["hang"], C["hold"], C["hit"], C["drop"]
    land_lib = ClipFeet("NinjaJump_Land", ref=0.6)
    jd_path = os.path.join(mj.MOCAP, f"{LAND_SRC}.vrma")
    if not os.path.exists(jd_path):
        # (Mixamo's, kept out of the repo: without it the meteor is kept as fire-casts-anim.js has it, the rest made
        # again)
        print(f"no {LAND_SRC}.vrma in {mj.MOCAP}: fc_c kept as fire-casts-anim.js has it (to make it again too: node "
              f"tools/mixamo-to-vrma.mjs assets/animations/mixamo {LAND_SRC}.fbx, Mixamo's, kept out of the repo)")
        KEPT.append("fc_c")
        return clips, marks, notes
    jd = mj.Clip(jd_path)
    sgn = {"left": 1.0, "right": -1.0}

    def posed(base, lean_deg=0.0, look_up=0.0, arms=None, legs=None, feet=None, hips_y=None):
        """A key pose: her body from `base` leaned forward lean_deg (her hips and her back, half each), her head lifted
        look_up degrees, her arms laid (side -> (d, f, wrist), d and f with x for the left arm: the right's is mirrored),
        her legs turned (bone -> local turn) or put on the ground (feet)."""
        L = dict(base.L)
        if lean_deg:
            L["hips"] = rx(math.radians(lean_deg * 0.5)) @ L["hips"]
            for b_, part in (("spine", 0.2), ("chest", 0.15), ("upperChest", 0.15)):
                L[b_] = L[b_] @ rx(math.radians(lean_deg * part))
        if look_up:
            for b_, part in (("neck", 0.45), ("head", 0.55)):
                L[b_] = L[b_] @ rx(math.radians(-look_up * part))
        if legs:
            L.update(legs)
        hips = np.array(base.hips, dtype=float)
        if hips_y is not None:
            hips[1] = hips_y
        if arms:
            for side in SIDES:
                d, f, wr = arms
                s_ = sgn[side]
                arm_to(L, hips, side, (d[0] * s_, d[1], d[2]), (f[0] * s_, f[1], f[2]), wr)
        p = Pose(L, hips, feet if feet is not None else {})
        if feet:                                                      # (her legs as they are laid on the ground)
            Ls, h_ = settle(p)
            p = Pose(Ls, h_, feet)
        return p

    stand_feet = {s: (mj.IDLE_P[f"{s}Toes"].copy(), mj.IDLE_R[f"{s}Foot"], None) for s in SIDES}
    tip_feet = {s: (mj.IDLE_P[f"{s}Toes"].copy(), foot_turned(s, mc.IDLE_YAW[s], 0.75), None) for s in SIDES}
    LEG = lambda th_l, sh_l, ft_l, th_r, sh_r, ft_r, out=6.0: {
        "leftUpperLeg": ry(math.radians(out)) @ rx(math.radians(-th_l)), "leftLowerLeg": rx(math.radians(sh_l)),
        "leftFoot": rx(math.radians(ft_l)), "rightUpperLeg": ry(math.radians(-out)) @ rx(math.radians(-th_r)),
        "rightLowerLeg": rx(math.radians(sh_r)), "rightFoot": rx(math.radians(ft_r))}
    low = land_lib.at(0.085)           # (the library's landing on its way down: her hips 0.6 m up)
    k_crouch = posed(low, 14.0, 22.0, ((0.32, -0.72, -0.62), (0.16, -0.82, -0.55), 12.0), feet=stand_feet)
    k_swing = posed(blend(low, IDLE, 0.5), 8.0, 24.0, ((0.2, -0.96, 0.18), (0.12, -0.6, 0.79), 18.0), feet=stand_feet)
    k_drive = posed(IDLE, -4.0, 26.0, ((0.24, 0.55, 0.80), (0.1, 0.72, 0.68), 30.0), feet=tip_feet,
                    hips_y=mj.IDLE_HIPS[1] + 0.06)
    ground_a = Keys([(0.0, IDLE), (C["crouch"][1] - 0.06, k_crouch), (C["crouch"][1] + 0.04, k_swing), (off, k_drive)])
    k_rise = posed(k_drive, -6.0, 30.0, ((0.22, 0.97, 0.10), (0.08, 0.99, 0.16), 45.0), LEG(48, 92, 30, 28, 70, 36))
    k_top = posed(k_drive, -12.0, 28.0, ((0.30, 0.94, -0.10), (0.05, 0.85, -0.52), 30.0), LEG(10, 88, 38, -4, 78, 40))
    # hung at the top: her hands going back over her head, her back bending, her knees drawn back (never held still)
    k_hang = posed(k_drive, -16.0, 25.0, ((0.36, 0.90, -0.22), (-0.2, 0.3, -0.93), 22.0), LEG(2, 90, 40, -10, 84, 40))
    k_wind = posed(k_drive, -22.0, 22.0, ((0.42, 0.82, -0.34), (-0.48, -0.22, -0.85), 18.0), LEG(-8, 94, 42, -16, 84, 40))
    k_hurl = posed(k_drive, 26.0, 0.0, ((0.2, 0.2, 0.96), (0.02, 0.55, 0.83), 66.0), LEG(40, 70, 34, 28, 80, 30))
    # (her arms on after the hurl, forward and down: the landing's own arms are up from its leap, and take over only as
    # her feet touch)
    k_follow = posed(k_drive, 18.0, 6.0, ((0.28, -0.45, 0.85), (0.1, -0.25, 0.96), 32.0), LEG(30, 40, 24, 16, 30, 22))
    air = Keys([(off, k_drive), (off + 0.14, k_rise), (top, k_top), (hang, k_hang), (hold, k_wind), (hit, k_hurl),
                (hit + 0.12, k_follow)], a=0.12)
    ARM_BONES = {b_ for b_ in sk.node if b_.startswith(("left", "right")) and not b_.endswith(("UpperLeg", "LowerLeg", "Foot", "Toes"))}

    # her root's way forward (m), and how high her hips are off the ground as she left it
    def ahead_of(t):
        z0, z1, z2 = C_TRAVEL
        if t <= off:
            return 0.0
        if t <= top:                                                  # (off at her run-up's pace, slower to the top)
            u = (t - off) / (top - off)
            return z0 * (2 * u - u * u)
        if t <= drop:
            return z0 + (z1 - z0) * (t - top) / (drop - top)
        return None                                                   # (down: below, once her landing is known)

    def mocap_at(m_):
        """Her Mixamo landing at its own time m_: her bones' turns, its hips and its toes and palms (its own lengths)."""
        L_, h_ = jd.at(m_)
        R_, P_ = mj.fk(L_, h_)
        return L_, h_, P_

    def dive_at(t, t_land, floor):
        """In the air after the hurl: from her hurl into the landing's fall (its own time ending at its touch as hers
        does), her hips as the pull has them."""
        p = air.at(t)
        m_ = LAND_AT["touch"] + (t - t_land)
        L_, _, _ = mocap_at(m_)
        w = ease((t - hit - 0.02) / max(0.02, t_land - 0.03 - hit - 0.02))
        q = blend(Pose(p.L, p.hips, {}), Pose(dict(L_), p.hips, {}), w)
        L = {b_: (p.L[b_] if b_ in ARM_BONES else q.L[b_]) for b_ in q.L}     # (her arms her own till she is down)
        h = np.array([mj.IDLE_HIPS[0], k_drive.hips[1] + lift_of(t, off, top, drop, floor=floor), mj.IDLE_HIPS[2]])
        return Pose(L, h, {})

    def lowest_toe(q):
        _, P_ = mj.fk(q.L, q.hips)
        return min(P_[f"{s_}Toes"][1] for s_ in SIDES)

    # her toes down: found as her legs are then (the landing's fall reaching for the ground), three times over
    t_land = hit + 0.14
    for _ in range(4):
        t = hit
        while lowest_toe(dive_at(t, t_land, -2.0)) > GROUND and t < hit + 0.6:
            t += 1.0 / 600
        t_land = t
    floor = lift_of(t_land, off, top, drop, floor=-2.0)
    touch = dive_at(t_land, t_land, floor)
    _, P_t = mj.fk(touch.L, touch.hips)
    base = {s_: np.array([P_t[f"{s_}Toes"][0], GROUND, P_t[f"{s_}Toes"][2]]) for s_ in SIDES}
    L0, h0, P0 = mocap_at(LAND_AT["touch"])
    toe0 = {s_: P0[f"{s_}Toes"] for s_ in SIDES}
    c0 = np.mean([toe0[s_] for s_ in SIDES], axis=0)
    cb = np.mean([base[s_] for s_ in SIDES], axis=0)
    # her root brought under where she came down, as her body sinks (what is hers in the clip goes back by as much)
    under = np.array([cb[0] - np.mean([IDLE_TOE[s_][0] for s_ in SIDES]), 0.0, cb[2] - np.mean([IDLE_TOE[s_][2] for s_ in SIDES])])
    shift = lambda t: under * ease((t - t_land) / LAND["centre"])
    z_down = C_TRAVEL[2]

    def way(t):
        """Her root's way, (her left, ahead) m from where she stood."""
        a_ = ahead_of(t)
        if a_ is not None:
            return 0.0, a_
        z1 = C_TRAVEL[1]
        if t <= t_land:                                               # (driven down and on after it, faster and faster)
            u = (t - drop) / (t_land - drop)
            v1 = (z1 - C_TRAVEL[0]) / (drop - top)                    # (her pace through the hang)
            # a curve from z1 at that pace to z_down
            return 0.0, z1 + v1 * (t - drop) + (z_down - z1 - v1 * (t_land - drop)) * u * u
        sh = shift(t)
        return float(sh[0]), z_down + float(sh[2])

    palm_flat = {"left": ry(-math.pi / 2 + math.radians(18)), "right": ry(math.pi / 2 - math.radians(18))}
    climb = _tool("climb_top", "make-climb-top-anim.py")              # (its reach: a limb's tip brought to a place)

    def landing_at(t):
        """Down: her Mixamo landing on her feet where they came down, its hips over them as its are over its own; its
        palms put flat on the ground where its are; then up out of it (the library's landing's rise)."""
        sh = shift(t)
        m_ = LAND_AT["touch"] + (t - t_land) * ((LAND_AT["low"] - LAND_AT["touch"]) / LAND["low"])
        if t - t_land > LAND["low"]:                                  # (held low, a little rising, as its own)
            m_ = LAND_AT["low"] + (t - t_land - LAND["low"]) * ((LAND_AT["hold"] - LAND_AT["low"]) / (LAND["hold"] - LAND["low"]))
        m_ = min(m_, LAND_AT["hold"] + 0.3)
        L_, h_, P_ = mocap_at(m_)
        feet = {}
        for s_ in SIDES:
            d = P_[f"{s_}Toes"] - toe0[s_]
            toe = base[s_] + np.array([d[0], max(0.0, P_[f"{s_}Toes"][1] - 0.008), d[2]]) - sh
            Rf = mj.fk(L_, h_)[0][f"{s_}Foot"]
            feet[s_] = (toe, Rf, None)
        hips = cb + (np.array(h_) - c0) - sh
        hips[1] = GROUND + (h_[1] - c0[1])
        La = dict(L_)
        k_arms = ease((t - t_land) / 0.12)                            # (her arms from the hurl's on into the landing's)
        if k_arms < 1.0:
            for b_ in ARM_BONES:
                La[b_] = slerp_m(touch.L[b_], L_[b_], k_arms)
        p = Pose(La, hips, feet)
        Ls, hs = settle(p)
        p = Pose(Ls, hs, feet)
        # her palms on the ground where its are (her arms are shorter than the capture's)
        w = ease((m_ - LAND_AT["hands"][0]) / (LAND_AT["hands"][1] - LAND_AT["hands"][0])) * (1 - ease((t - t_land - LAND["hold"]) / 0.16))
        if w > 1e-3:
            R_, P_h = mj.fk(p.L, p.hips)
            for s_ in SIDES:
                tip = f"{s_}MiddleProximal"
                pm = P_[tip] if tip in P_ else P_[f"{s_}Hand"]
                at = cb + np.array([pm[0] - c0[0], 0.0, pm[2] - c0[2]]) - sh
                at[1] = GROUND + 0.012
                end_R = slerp_m(R_[f"{s_}Hand"], palm_flat[s_], w)  # (her hand turned flat as it comes down)
                climb.reach(R_, P_h, (f"{s_}UpperArm", f"{s_}LowerArm", f"{s_}Hand", tip), at, w, end_R)
            p = Pose(mj.locals_from(R_), p.hips, p.feet)
        # her head up, on where she hurled it (the capture looks down at its hands): lifted smoothly, not by look_ahead,
        # whose turn back starts only once her face is a way off the ground and would snap in
        lift_head = LAND_LOOK * ease((t - t_land) / 0.16)
        L = dict(p.L)
        for b_, part in (("upperChest", 0.2), ("neck", 0.35), ("head", 0.45)):    # (her chest a little up with it)
            L[b_] = L[b_] @ rx(math.radians(-lift_head * part))
        return open_hands(Pose(L, p.hips, p.feet), 0.9, 0.9)

    rise_from = 0.17                                                  # (the library's landing, out of its crouch, standing at 0.8)

    def after(t):
        if t <= t_land + LAND["hold"]:
            return landing_at(t)
        u = (t - t_land - LAND["hold"]) / (LAND["up"] - LAND["hold"])
        r = land_lib.at(rise_from + u * (0.8 - rise_from))
        sh = shift(t)
        held = landing_at(t_land + LAND["hold"])
        feet = {s_: (held.feet[s_][0], held.feet[s_][1], None) for s_ in SIDES}
        r = Pose(r.L, r.hips - sh + np.array([cb[0], 0.0, cb[2]]) - np.array([mj.IDLE_HIPS[0], 0.0, mj.IDLE_HIPS[2]]) * 0.0, feet)
        return blend(held, r, ease(u / 0.35))

    stand_at = t_land + LAND["up"]

    def pose_c(t):
        if t < off:
            p = ground_a.at(t)
        elif t < hit:
            p = air.at(t)
            p = Pose(p.L, np.array([mj.IDLE_HIPS[0], k_drive.hips[1] + lift_of(t, off, top, drop), mj.IDLE_HIPS[2]]), {})
        elif t < t_land:
            p = dive_at(t, t_land, floor)
        else:
            p = after(t)
        k = bump(t, 0.36, 0.5, hit + 0.06, hit + 0.35)
        if t < t_land:
            p = open_hands(p, 0.5 + 0.45 * k, 0.5 + 0.45 * k)
        return blend(p, IDLE, ease((t - stand_at + 0.25) / 0.25))

    dur = stand_at + 0.05
    cm = dict(hand="B", hit=hit, again=round(t_land + LAND["hold"] - 0.05, 3), leave=(stand_at - 0.25, dur), fx=C_FX)
    pc = pose_c(hit)
    wx, wz = way(hit)
    at_c = (palm_at(pc, "left") + palm_at(pc, "right")) / 2 + np.array([wx, 0.0, wz + C_AHEAD])
    n = int(round(dur * FPS)) + 1
    path = []
    for i in range(n):
        x_, z_ = way(i / FPS)
        path += [round(x_ / HH, 4), round(z_ / HH, 4)]
    # where her feet are as they leave the ground and as they come down, and the way she is going as she dives (her
    # left, up, ahead from where she stood; the effects that go with her move are made there: vfx-gym.html)
    c_off = np.mean([IDLE_TOE[s_] for s_ in SIDES], axis=0)
    wl = way(t_land)
    c_land = cb + np.array([wl[0], 0.0, wl[1]])
    t1, t2 = hit + 0.02, hit + 0.06
    dv = np.array([way(t2)[0] - way(t1)[0], lift_of(t2, off, top, drop, floor=floor) - lift_of(t1, off, top, drop, floor=floor),
                   way(t2)[1] - way(t1)[1]]) / (t2 - t1)
    hh = lambda v: [round(float(x) / HH, 4) for x in v]
    dive_from = np.array(pc.hips) + np.array([way(hit)[0], 0.0, way(hit)[1]])
    done("fc_c", cm, pose_c, dur=dur, extra={"at": hh(at_c), "path": path, "feetOff": hh(c_off), "feetDown": hh(c_land),
                                             "diveFrom": hh(dive_from),
                                             "dive": [round(float(x), 3) for x in dv],
                                             "beats": {"takeoff": off, "hang": top, "hurl": hit, "land": round(t_land, 3)}})
    vland = (lift_of(t_land - 0.005, off, top, drop, floor=floor) - lift_of(t_land, off, top, drop, floor=floor)) / 0.005
    print(f"   the meteor: off the ground {off:.2f} s, at the top {top:.2f} s, hung to {hold:.2f}, hurled at {hit:.2f} "
          f"(the kit's meteor begun at {C_FX:.2f}), down {t_land:.3f} s at {vland:.1f} m/s, standing {stand_at:.2f} s; "
          f"{way(t_land)[1]:.2f} m on, her root under her by {LAND['centre']:.2f} s after; her hips {pc.hips[1]:.2f} m up as she hurls")

    return clips, marks, notes


# ---------------------------------------------------------------- writing it

KEPT = []                # clips that could not be made again here (their capture is not in the repo): kept as written


def as_written(path):
    """What fire-casts-anim.js has now: its baked clips, FIRE_CASTS' marks, and its header's line for each clip."""
    with open(path, encoding="utf-8") as fh:
        text = fh.read()
    part = lambda name: json.loads(text.split(f"export const {name} = ", 1)[1].split(";\n", 1)[0])
    lines = {ln.split()[1]: ln for ln in text.splitlines() if ln.startswith("//   fc_")}
    return part("CHARACTER_ANIM")["clips"], part("FIRE_CASTS")["clips"], lines


def main():
    clips, marks, notes = build()
    anim = {"fps": FPS, "forwardYaw": 3.1416, "hipsBone": "J_Bip_C_Hips", "hipsUnit": "hipsHeight",
            "clips": {name: mc.baked(frames, loop) for name, (frames, loop) in clips.items()}}
    for c in anim["clips"].values():            # (to three places: a quaternion's part to 0.0005, under a tenth of a degree)
        c["tracks"] = {b: [round(x, 3) + 0.0 for x in v] for b, v in c["tracks"].items()}
        c["hips"] = [round(x, 3) + 0.0 for x in c["hips"]]
    if KEPT:
        old_clips, old_marks, old_lines = as_written(os.path.join(REPO, "fire-casts-anim.js"))
        for name in KEPT:
            anim["clips"][name], marks[name] = old_clips[name], old_marks[name]
            notes.append(old_lines[name])
    casts = {"fps": FPS, "kit": KIT, "clips": marks}
    head = ("// fire-casts-anim.js: written by tools/make-fire-casts-anim.py; do not edit by hand.\n"
            "// Her fire casts in the VFX gym (vfx-gym.html), for VRoid bones: the library's moves (Quaternius, CC0) and,\n"
            "// for the meteor's landing, Mixamo's \"Jumping Down 4\" (Adobe: free to use in this game, not CC0), posed\n"
            "// again for her and timed to the fire kit's (vfx-fireball.js). Hips path in hips heights.\n"
            "// FIRE_CASTS: how long each is (dur), when the cast leaves her hand (hit), which (hand: L, R, B both, LR in\n"
            "// turn), when the next beat may begin (cancel) or she may act again (again), where her palm is as it leaves\n"
            "// (at: her left, up, ahead from where she stood, hips heights); fx: s after the press the kit's orb is begun.\n"
            "// The meteor (fc_c) also: her root's way (path: her left, ahead, hips heights, per frame), the beats of her\n"
            "// move (beats: s), where her feet leave the ground and come down (feetOff, feetDown), where her hips are as she\n"
            "// hurls it (diveFrom) and how she dives then (dive: m/s her left, up, ahead).\n"
            + "\n".join(notes) + "\n")
    path = os.path.join(REPO, "fire-casts-anim.js")
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(head + "export const CHARACTER_ANIM = " + json.dumps(anim, separators=(",", ":")) + ";\n"
                 + "export const FIRE_CASTS = " + json.dumps(casts, separators=(",", ":")) + ";\n")
    print(f"wrote {path} ({os.path.getsize(path) // 1024} KB)")


if __name__ == "__main__":
    main()
