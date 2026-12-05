#!/usr/bin/env python3
"""Make her fire casts for the VFX gym (vfx-gym.html, 🔥 ไฟ) into fire-casts-anim.js: how her body goes when she casts
the fire's skills. Asked for on 5 Dec 2026 ("อยาก ทำ อนิเมชั่น จังหวะ การร่าย สกิล ให้ ดู แอคชั่น หลากหลาย อลังการ"); she
chose a body language of its own for each element, fire first (fierce, heavy, a fighter's: palms, a stomp, a leap and
a blow down), moves that may leave the ground, and the library's moves first, Mixamo's where it has none:

  fc_q1   <- the library's Punch_Jab        เร็ว, the first beat: a palm struck out with her left hand, quick
  fc_q2   <- the library's Punch_Cross      เร็ว, the second: her right palm, her hips turned into it
  fc_q3   <- the library's Melee_Hook       เร็ว, the third and heavy beat: coiled away, a long step in and a low
              and Melee_Hook_Rec            lunge, her right palm driven out level at what she casts at; she steps
                                            back up into her standing pose (the chain is quick, quick, heavy)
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
from vrma_pose import LIB, REPO, rx, ry, rz, slerp_m, unit  # noqa: E402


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
# the heavy beat: Melee_Hook coils (to 0.10), lunges (its front foot down at 0.20, its hand out at 0.27), holds; then
# Melee_Hook_Rec steps back up (0.55 s), here as the clip's 0.47 on. The kit's orb is begun Q3_FX s after the press so
# that it leaves as her palm does (Q3_FX + KIT.quick)
Q3_FX = 0.12             # (her palm out at 0.36 s: the kit's 0.24 after it)
Q3 = dict(src="Melee_Hook", rec="Melee_Hook_Rec",
          warp=[(0, 0.0), (0.14, 0.10), (0.24, 0.20), (0.36, 0.27), (0.50, 0.42), (0.64, 0.62), (1.00, 1.02)],
          enter=0.14, leave=(0.72, 1.06), hit=0.36, cancel=0.52, hand="R")
Q3_DEPTH = 0.62          # of the hook's drop: its hips go down 0.37 of a metre from its guard; hers, this much of it
Q3_GUARD_HIPS = 0.83     # the library's boxer's hips in its guard (m)
Q3_UP = 24.0             # degrees she is stood up out of the hook's dive forward as she lunges (her head up, on it)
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

# ---- ชาร์จ, the meteor: down, up off the ground, the top, the hurl, down, the landing (s from the press)
C = dict(crouch=(0.0, 0.30), drive=0.42, top=0.70, hold=0.86, hit=KIT["meteor"], down=None, land=0.22, stand=(1.36, 1.92))
C_UP = 0.95              # m her hips go up off the ground at the top (the game's own first jump: about a metre)
G_LIB = 22.0             # m/s² the pull on her, in the library's lengths (the game's 24.8 at 1.75 m)
C_FLOAT = 0.18           # of that pull while she is at the top, the meteor over her (the move needs the time there)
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


def lift_of(t, off, top, hold, g=G_LIB, float_=C_FLOAT, up=C_UP, floor=0.0):
    """How high (m) her hips are over where they were as her toes left the ground (`off`): up under the game's pull to
    `up` at `top`, held there under a little of it until `hold` (the meteor over her), then down under all of it, no
    lower than `floor` (under 0: her legs reach down further than they were as she left)."""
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
    return max(floor, yh + vh * s - 0.5 * g * k * s * s)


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

    # ---- เร็ว 3: the heavy beat. Coiled away, the long step in, low; her palm driven out level; back up into her stance
    crouch3 = lambda y: mj.IDLE_HIPS[1] - (Q3_GUARD_HIPS - y) * Q3_DEPTH
    s3 = Joined(Q3["src"], Q3["rec"], height=crouch3)
    strike3 = lambda t: bump(t, 0.20, 0.33, 0.54, 0.80)

    def pose3(s, t):
        k = strike3(t)
        p = lean(s3.at(s), -Q3_UP * bump(t, 0.16, 0.30, 0.55, 0.85))   # (the hook dives after a body; she stays up)
        # coiled side on: her left palm out at what she casts at, her right drawn back to her hip; then the right
        # driven out as the left is drawn back to her hip
        p = laid(p, "left", GUIDE, bump(t, -0.02, 0.14, 0.18, 0.34))
        p = laid(p, "left", HIKITE, bump(t, 0.20, 0.36, 0.55, 0.85))
        p = laid(p, "right", HIKITE, bump(t, -0.02, 0.14, 0.20, 0.32))
        p = palm(p, "left", bump(t, 0.0, 0.08, 0.2, 0.3), angle=0.0)   # (its own wrist is bent back already: its fingers)
        p = palm(aim_arm(p, "right", k, drop=0.0), "right", k)
        return look_ahead(p, most=60.0)          # (coiled away, her eyes stay on it)
    q3 = dict(Q3, fx=Q3_FX)
    p3 = move(Q3, pose3, cut2)
    done("fc_q3", q3, p3, extra={"at": at_of(p3, Q3["hit"], "right")})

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

    # ---- ชาร์จ: the meteor. On the ground (her feet where she stands), in the air (her legs as posed), down again
    off, top, hold = C["drive"], C["top"], C["hold"]
    land = ClipFeet("NinjaJump_Land", ref=0.6)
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
    low = land.at(0.085)           # (the library's landing on its way down: her hips 0.6 m up)
    deep = land.at(0.15)
    k_crouch = posed(low, 14.0, 22.0, ((0.32, -0.72, -0.62), (0.16, -0.82, -0.55), 12.0), feet=stand_feet)
    k_swing = posed(blend(low, IDLE, 0.5), 8.0, 24.0, ((0.2, -0.96, 0.18), (0.12, -0.6, 0.79), 18.0), feet=stand_feet)
    k_drive = posed(IDLE, -4.0, 26.0, ((0.24, 0.55, 0.80), (0.1, 0.72, 0.68), 30.0), feet=tip_feet,
                    hips_y=mj.IDLE_HIPS[1] + 0.06)
    ground_a = Keys([(0.0, IDLE), (C["crouch"][1] - 0.06, k_crouch), (C["crouch"][1] + 0.04, k_swing), (off, k_drive)])
    k_rise = posed(k_drive, -6.0, 30.0, ((0.22, 0.97, 0.10), (0.08, 0.99, 0.16), 45.0), LEG(48, 92, 30, 28, 70, 36))
    k_top = posed(k_drive, -12.0, 28.0, ((0.30, 0.94, -0.10), (0.05, 0.85, -0.52), 30.0), LEG(10, 88, 38, -4, 78, 40))
    k_wind = posed(k_drive, -20.0, 22.0, ((0.42, 0.82, -0.34), (-0.48, -0.22, -0.85), 18.0), LEG(-6, 92, 42, -14, 82, 40))
    k_hurl = posed(k_drive, 26.0, 0.0, ((0.2, 0.2, 0.96), (0.02, 0.55, 0.83), 66.0), LEG(40, 70, 34, 28, 80, 30))
    # (her elbows bent the same way, a little, from the hurl to her landing: an arm near straight has no way it turns)
    k_follow = posed(k_drive, 18.0, 6.0, ((0.28, -0.45, 0.85), (0.1, -0.25, 0.96), 32.0), LEG(30, 40, 24, 16, 30, 22))
    k_reach = posed(k_drive, 12.0, 8.0, ((0.34, -0.55, 0.76), (0.12, -0.35, 0.93), 24.0), LEG(16, 22, 12, 6, 14, 10))
    air = Keys([(off, k_drive), (off + 0.14, k_rise), (top, k_top), (hold - 0.02, k_wind), (C["hit"], k_hurl),
                (C["hit"] + 0.1, k_follow), (C["hit"] + 0.16, k_reach)], a=0.12)
    floor = [-1.0]                              # (how low her hips go: where they are as her toes touch, found below)

    def in_air(t):
        p = air.at(t)
        h = np.array(p.hips, dtype=float)
        h[1] = k_drive.hips[1] + lift_of(t, off, top, hold, floor=floor[0])
        return Pose(p.L, h, {})

    # her feet down: the first moment her lowest toes, as her legs are then (each a little behind), are on the ground
    t_land = hold
    while True:
        q = in_air(t_land)
        _, P_ = mj.fk(q.L, q.hips)
        if min(P_[f"{s}Toes"][1] for s in SIDES) <= GROUND:
            break
        t_land += 1.0 / 600
    floor[0] = lift_of(t_land, off, top, hold, floor=-1.0)

    touch = in_air(t_land)
    R_, P_ = mj.fk(touch.L, touch.hips)
    land_feet = {s: (np.array([P_[f"{s}Toes"][0], GROUND, P_[f"{s}Toes"][2]]), foot_turned(s, mc.IDLE_YAW[s]), None)
                 for s in SIDES}
    # (her toes touch first, her feet still pointed as they were in the air; her heels come down as she sinks)
    toes_first = {s: (land_feet[s][0], foot_turned(s, mc.IDLE_YAW[s], max(0.0, mj.pitch_of(R_[f"{s}Foot"], s))), None)
                  for s in SIDES}
    k_touch = posed(touch, feet=toes_first)
    k_deep = posed(deep, 6.0, 30.0, ((0.38, -0.52, 0.76), (0.14, -0.38, 0.91), 20.0), feet=land_feet)
    # (not each other's mirror: her right hand down before her, her left swept back and out)
    k_deep = laid(k_deep, "left", ((0.55, -0.45, -0.70), (0.45, -0.15, -0.88), 15.0), 1.0)
    k_deep = laid(k_deep, "right", ((0.12, -0.70, 0.70), (0.05, -0.80, 0.60), 25.0), 1.0)
    rise_from = 0.17                                                   # (the library's landing, out of its crouch, standing at 0.8)
    sink = t_land + C["land"] * 0.75
    ground_c = Keys([(t_land, k_touch), (sink, k_deep)], a=0.06)

    def after(t):
        if t <= sink:
            return ground_c.at(t)
        r = land.at(rise_from + (t - sink) * 1.25)
        r = Pose(r.L, r.hips, land_feet)                              # (her feet stay where she came down)
        return blend(k_deep, look_ahead(r), ease((t - sink) / 0.25))

    def pose_c(t):
        if t < off:
            p = ground_a.at(t)
        elif t < t_land:
            p = in_air(t)
        else:
            p = after(t)
        k = bump(t, 0.36, 0.5, C["hit"] + 0.06, C["hit"] + 0.35)
        p = open_hands(p, 0.5 + 0.45 * k, 0.5 + 0.45 * k)
        return blend(p, IDLE, ease((t - C["stand"][0]) / (C["stand"][1] - C["stand"][0])))

    cm = dict(hand="B", hit=C["hit"], again=round(t_land + 0.35, 3), leave=C["stand"])
    pc = pose_c(C["hit"])
    at_c = (palm_at(pc, "left") + palm_at(pc, "right")) / 2 + np.array([0.0, 0.0, C_AHEAD])
    lifts = [round(lift_of(i / FPS, off, top, hold) / HH, 4) for i in range(int(round(C["stand"][1] * FPS)) + 1)]
    done("fc_c", cm, pose_c, extra={"at": [round(float(v) / HH, 4) for v in at_c], "lift": lifts,
                                     "air": [off, round(t_land, 3)]})
    print(f"   the meteor: off the ground {off:.2f} s, at the top {top:.2f} s, held to {hold:.2f}, down {t_land:.3f} s; "
          f"her palms {at_c[1]:.2f} m up as it leaves")

    return clips, marks, notes


# ---------------------------------------------------------------- writing it

def main():
    clips, marks, notes = build()
    anim = {"fps": FPS, "forwardYaw": 3.1416, "hipsBone": "J_Bip_C_Hips", "hipsUnit": "hipsHeight",
            "clips": {name: mc.baked(frames, loop) for name, (frames, loop) in clips.items()}}
    for c in anim["clips"].values():            # (to three places: a quaternion's part to 0.0005, under a tenth of a degree)
        c["tracks"] = {b: [round(x, 3) + 0.0 for x in v] for b, v in c["tracks"].items()}
        c["hips"] = [round(x, 3) + 0.0 for x in c["hips"]]
    casts = {"fps": FPS, "kit": KIT, "clips": marks}
    head = ("// fire-casts-anim.js: written by tools/make-fire-casts-anim.py; do not edit by hand.\n"
            "// Her fire casts in the VFX gym (vfx-gym.html), for VRoid bones: the library's moves (Quaternius, CC0) posed\n"
            "// again for her and timed to the fire kit's (vfx-fireball.js). Hips path in hips heights.\n"
            "// FIRE_CASTS: how long each is (dur), when the cast leaves her hand (hit), which (hand: L, R, B both, LR in\n"
            "// turn), when the next beat may begin (cancel) or she may act again (again), where her palm is as it leaves\n"
            "// (at: her left, up, ahead from her root, hips heights); fx: s after the press the kit's orb is begun.\n"
            + "\n".join(notes) + "\n")
    path = os.path.join(REPO, "fire-casts-anim.js")
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(head + "export const CHARACTER_ANIM = " + json.dumps(anim, separators=(",", ":")) + ";\n"
                 + "export const FIRE_CASTS = " + json.dumps(casts, separators=(",", ":")) + ";\n")
    print(f"wrote {path} ({os.path.getsize(path) // 1024} KB)")


if __name__ == "__main__":
    main()
