#!/usr/bin/env python3
"""Make her body for ☀️ ตะวันถล่ม, the fire's ultimate in the VFX gym (vfx-gym.html), into sunfall-anim.js.

Round 2 of the fire's own body (5 Dec 2026; README, *The fire's own body*). The plan she said yes to: "ลอยขึ้นตอนหอกไฟพุ่ง
ค้างกลางอากาศให้ผมกับกระโปรงปลิว เรียกดวงอาทิตย์ แล้วดึงมันลงมาพร้อมกับตัวเองที่ลงถึงพื้นตอนกระแทก". She sent seven of
Mixamo's spell moves for it and said to choose ("เลือกเอาเลย"). Chosen: Standing 2H Cast Spell 01 (both hands up, a slam
down into a crouch, a spring up with both hands thrust at the sky) for the opening, and Standing 2H Magic Area Attack 01
(both hands up over the head, slammed down to the ground into a deep crouch) for the fall. Mixamo has no float: the
hang is made here, as the barrier's was (tools/make-barrier-anim.py).

  fc_u   0.00    her hands swept up over her head as the circle opens, the power gathering in them (Cast Spell, its
                 rise, played slowly)
         lances  her palms slammed down at the ground as the lances stand up out of the circle (its slam), low
         OFF     up off her toes, both hands thrust at the sky, as the lances shoot up (its spring), and carried up with
                 them: up U m by the time the pillar goes up
         pillar  hung in the air: a slow bob, her legs changing places, her right hand reaching up, her left let down
         ring    as the ring of fire tears the clouds open her arms are swept apart: her right up and out, her left down
                 and back (a line through her, not a star), her chest open, her head up
         sun     her right hand reaching for the sun as it comes down through the hole, palm up
         condense  both hands up over her head, drawn up a little, her knees drawn up (Area Attack, its wind-up)
         fall    thrown down with the sun, her hands brought down; her legs reach for the ground; her toes down about
                 a quarter of a second later; her palms down at the ground as it lands (impact), the deep crouch taking
                 her weight; held low through the blast; up into her standing pose

The times are SUNFALL_TIME's, read from vfx-sunfall.js: change one there, run this again.

What is kept of each Mixamo move: its arms, back, head and hips' turns, its timing within each part (played faster or
slower: OPEN_WARP, FALL_WARP). What is made again (README, "The animation standard"; the fire's and the magic combo's
posing kits, tools/make-fire-casts-anim.py and tools/make-magic-combo-anim.py, are used):

  - Her standing pose is the base: she leaves the ground from how she stands and comes down into it, each foot from
    its own place and back to it. On the ground her feet are where her standing pose has them and her legs are laid on
    them by two-bone IK; her hips are the capture's, as high over her feet as hers stand.
  - In the air her legs are posed here (the captures stand), and her hips go up and down as LIFT says: carried up with
    the lances, hung with a slow bob, drawn up a little as she winds up, thrown down after the sun (faster than a fall:
    it pulls her) and taken up by the crouch as she lands.
  - Nothing held still while she hangs: her hips bob, her legs change places, her arms move from one shape to the next.

SUNFALL_BODY says how long it is (`dur`), when she may act again (`again`), the beats of her move (`beats`: s from the
press: slam (her palms lowest), takeoff, hang, fall, land) and where things are (her left, up, ahead from her root, in hips heights): her palms
as the power gathers in them (`gather`), her palms as she slams them down (`slam`), the middle of her feet as they
leave the ground (`feetOff`) and as they come down (`feetDown`). Usage (from the repo folder; needs numpy, and the two
Mixamo moves made .vrma first; Mixamo's moves are not kept in the repo):

  node tools/mixamo-to-vrma.mjs assets/animations/mixamo assets/animations/mixamo/Standing_2H_Cast_Spell_01.fbx \\
       assets/animations/mixamo/Standing_2H_Magic_Area_Attack_01.fbx
  python3 tools/make-sunfall-anim.py
"""
import importlib.util
import json
import math
import os
import re
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from vrma_pose import REPO, quat_of, rx, ry, rz, slerp_m  # noqa: E402


def _tool(name, file):
    spec = importlib.util.spec_from_file_location(name, os.path.join(HERE, file))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


fc = _tool("fire_casts", "make-fire-casts-anim.py")       # the fire's posing kit (and through it the magic combo's)
mc, mj = fc.mc, fc.mj
sk, HH = mc.sk, mc.HH
SIDES = mc.SIDES
Pose, blend, settle, ease, bump = mc.Pose, mc.blend, mc.settle, mc.ease, mc.bump
IDLE, GROUND = fc.IDLE, mc.GROUND
bake_mod = mc.bake_mod
FPS = 30                 # (a long clip: 30 a second is the captures' own rate, and half the file of 60)


def sunfall_time():
    """SUNFALL_TIME, as vfx-sunfall.js has it."""
    src = open(os.path.join(REPO, "vfx-sunfall.js"), encoding="utf-8").read()
    m = re.search(r"export const SUNFALL_TIME = \{(.*?)\};", src, re.S)
    if not m:
        raise SystemExit("no SUNFALL_TIME in vfx-sunfall.js")
    body = re.sub(r"//[^\n]*", "", m.group(1))
    return {k: float(v) for k, v in re.findall(r"(\w+)\s*:\s*([-\d.]+)", body)}


TL = sunfall_time()
CS, AA = "Standing_2H_Cast_Spell_01", "Standing_2H_Magic_Area_Attack_01"

# ---- the opening (her time s -> Cast Spell's s): up slowly over her head (its 0 .. 0.40) as the circle opens, slammed
# down as the lances stand up (its 0.78: her palms at their lowest), the crouch's bottom (its 1.0), sprung up (its 1.36:
# both hands at the sky)
OFF = 1.42               # s: her toes leave the ground (the lances shoot up at TL.launch)
OPEN_WARP = [(0.0, 0.0), (0.32, 0.16), (0.76, 0.40), (TL["lances"] - 0.03, 0.78), (TL["lances"] + 0.14, 1.0), (OFF, 1.36)]
OPEN_DEPTH = 1.0         # of the capture's crouch (its hips 0.24 m down)
GATHER_AT = 0.80         # s: where her palms are then is where the power gathers (the page's: anticipation)
RISE_KEEP = 0.45         # of a capture's hips going up over its standing height, kept
TIP_PER_M = 9.0          # radians her feet go up on their toes for each metre her hips are over their standing height
SWAY = 0.6               # of the captures' hips' way over the ground kept (their weight goes well onto one foot)

# ---- in the air
TOP = TL["pillar"]       # s: at the top
U = 1.00                 # m her hips go up (the library's lengths: about her own at 1.75 m)
BOB = (0.04, 0.55)       # m up and down while she hangs, and how many times a second
DRAW = 0.08              # m she is drawn up as she winds up (TL.condense .. TL.fall)
G_LIB = fc.G_LIB         # m/s² (the game's pull, in the library's lengths)
KICK = 2.6               # m/s she is thrown down as the sun falls ...
HEAVY = 1.15             # ... and pulled down this many times as hard as she would fall
REACH_TIP = 0.45         # radians her feet are on their toes as they reach for the ground
REACH_LEG = 0.90         # of her leg's length it reaches with (her knees soft as she comes down: a knee near straight
#                          would have to fold all at once as her weight comes on it)
PUSH = 0.20              # s her legs stay over where her feet stood as she leaves the ground, going into the hang's
PUSH_TIP = 0.95          # radians her feet are pointed as her toes leave it
SLAM_LEAN = 12.0         # degrees she leans forward over her hands as she slams them down
SLAM_PALM = 55.0         # degrees her hands are bent back at the wrist then (her palms down at the ground)
FALL_UPRIGHT = 26.0      # degrees her back is stood up out of the slam's dive while she is in the air

# ---- the fall (her time s -> Area Attack's s): its wind-up (0.80 .. 1.02: both hands up over its head), its slam
# (1.06 .. 1.40: the deep crouch, its hands at the ground); held low; up (to 2.0); into her standing pose
LOW_AFTER = 0.14         # s from her toes down to the crouch's bottom (her weight taken up)
HOLD_LOW = 0.36          # s held low after it, through the blast
RISE = 0.62              # s up out of the crouch (its 1.50 .. 2.0)
SETTLE = (0.40, 0.45)    # s she goes on with it (its 2.0 .. 2.45), and into her standing pose over the last of that


def LEG(th_l, sh_l, ft_l, th_r, sh_r, ft_r, out=6.0):
    """Her legs' own turns (degrees): each thigh forward, each knee bent, each foot pointed."""
    return {"leftUpperLeg": ry(math.radians(out)) @ rx(math.radians(-th_l)), "leftLowerLeg": rx(math.radians(sh_l)),
            "leftFoot": rx(math.radians(ft_l)), "rightUpperLeg": ry(math.radians(-out)) @ rx(math.radians(-th_r)),
            "rightLowerLeg": rx(math.radians(sh_r)), "rightFoot": rx(math.radians(ft_r))}


LEG_BONES = tuple(LEG(0, 0, 0, 0, 0, 0))
UPPER = tuple(b for b in sk.node if b not in LEG_BONES and not b.endswith("Toes"))


def key(base, lean=0.0, look=0.0, arms=None, legs=None, sway=0.0):
    """A pose in the air: base's body leaned (+ forward, - back: her hips half, her back half), her head lifted `look`
    degrees, a little turned (`sway`, + her right shoulder forward), her arms laid (side -> (upper arm, forearm,
    wrist degrees), in her root's frame: her left, up, ahead), her legs turned."""
    L = dict(base.L)
    if lean:
        L["hips"] = rx(math.radians(lean * 0.5)) @ L["hips"]
        for b_, part in (("spine", 0.2), ("chest", 0.15), ("upperChest", 0.15)):
            L[b_] = L[b_] @ rx(math.radians(lean * part))
    if sway:
        for b_, part in (("spine", 0.3), ("chest", 0.35), ("upperChest", 0.35)):
            L[b_] = L[b_] @ ry(math.radians(sway * part))
    if look:
        for b_, part in (("neck", 0.45), ("head", 0.55)):
            L[b_] = L[b_] @ rx(math.radians(-look * part))
    if legs:
        L.update(legs)
    hips = np.array(base.hips, dtype=float)
    if arms:
        for side, (d, f, wr) in arms.items():
            fc.arm_to(L, hips, side, d, f, wr)
    return Pose(L, hips, {})


class Planted(mc.Stance):
    """A capture made on the spot, on her own feet where they stand: the balls of her feet stay where her standing pose
    has them, turned as it has them; only how far each heel is off the ground is the capture's (its own feet shuffle
    as its weight goes: hers do not)."""

    def at(self, s):
        p = super().at(s)
        L, h = self.clip.at(s)
        R, _ = mj.fk(L, h)
        feet = {}
        up = max(0.0, float(p.hips[1]) - float(IDLE.hips[1]))         # (her hips over their standing height: on her toes)
        for side in SIDES:
            tip = max(mj.pitch_of(R[f"{side}Foot"], side) - self.tip0[side], up * TIP_PER_M)
            feet[side] = (np.array([mc.IDLE_TOE[side][0], GROUND, mc.IDLE_TOE[side][2]]),
                          mc.foot_turned(side, mc.IDLE_YAW[side], max(0.0, tip)), None)
        return Pose(p.L, p.hips, feet)


def hermite(y0, v0, y1, v1, d, s):
    """From y0 going v0 to y1 going v1 over d s, at s."""
    u = min(1.0, max(0.0, s / d))
    h00, h10, h01, h11 = 2 * u ** 3 - 3 * u ** 2 + 1, u ** 3 - 2 * u ** 2 + u, -2 * u ** 3 + 3 * u ** 2, u ** 3 - u ** 2
    return h00 * y0 + h10 * d * v0 + h01 * y1 + h11 * d * v1


def frames_of(pose, dur):
    return [settle(pose(i / FPS)) for i in range(int(round(dur * FPS)) + 1)]


def baked(frames):
    rot = {b: [] for b in sk.node}
    hips = []
    for L, h in frames:
        for b in sk.node:
            q = quat_of(L[b])
            if rot[b] and np.dot(rot[b][-1], q) < 0:
                q = -q
            rot[b].append(q)
        hips.append(tuple(float(v) for v in h))
    clip = {"times": [i / FPS for i in range(len(frames))], "rot": {b: [tuple(q) for q in v] for b, v in rot.items()},
            "hips": hips, "rest_hips": [0.0, HH, 0.0]}
    tracks, hips_flat, n = bake_mod.bake(clip)
    return {"duration": round((len(frames) - 1) / FPS, 4), "frames": n, "loop": False, "speed": 0.0, "tracks": tracks,
            "hips": hips_flat}


def build():
    IDLE_Y = float(IDLE.hips[1])
    for name in (CS, AA):
        if not os.path.exists(os.path.join(mj.MOCAP, f"{name}.vrma")):
            raise SystemExit(f"no {name}.vrma in {mj.MOCAP}: make it first (see the top of this file)")
    cs0 = mj.Clip(os.path.join(mj.MOCAP, f"{CS}.vrma")).at(0.0)[1][1]
    aa0 = mj.Clip(os.path.join(mj.MOCAP, f"{AA}.vrma")).at(0.0)[1][1]
    # (the captures stand with their knees bent and straighten them as they reach up: her standing pose is near
    # straight already, so of a rise over it only RISE_KEEP is kept, and she goes up on her toes for it)
    over = lambda c0, y, k: IDLE_Y - (c0 - y) * k if y <= c0 else IDLE_Y + (y - c0) * RISE_KEEP
    cs = Planted(CS, height=lambda y: over(cs0, y, OPEN_DEPTH), sway=SWAY)
    aa = Planted(AA, height=lambda y: over(aa0, y, 1.0), sway=SWAY)
    open_w = mc.mono(OPEN_WARP)

    # ---- on the ground: the opening, out of her standing pose
    def opening(t):
        p = cs.at(open_w(t))
        p = blend(IDLE, p, ease(t / 0.14))
        # the slam: her weight put forward over her hands, her palms turned down at the ground, pressing (till she springs)
        k = bump(t, TL["lances"] - 0.16, TL["lances"] - 0.02, TL["lances"] + 0.12, OFF - 0.04)
        p = mc.lean(p, SLAM_LEAN * k)
        for side in SIDES:
            p = fc.palm(p, side, k, angle=SLAM_PALM)
        return mc.look_ahead(mc.open_hands(p, 0.75 * ease(t / 0.4), 0.75 * ease(t / 0.4)))

    take = opening(OFF)
    h_off = np.array(take.hips, dtype=float)
    dt_ = 1.0 / 240
    v_off = (opening(OFF).hips[1] - opening(OFF - dt_).hips[1]) / dt_          # how fast her hips are going up as she leaves

    # ---- in the air: key poses of her body (her hips: LIFT, below)
    base = Pose(dict(take.L), h_off, {})
    k_launch = key(base, legs=LEG(4, 12, 48, -8, 18, 50))
    k_rise = key(base, lean=-6.0, look=24.0, legs=LEG(30, 62, 42, 6, 34, 46),
                 arms={"left": ((0.30, 0.94, 0.16), (0.18, 0.97, 0.12), 18.0),
                       "right": ((-0.24, 0.96, 0.15), (-0.12, 0.98, 0.10), 22.0)})
    k_top = key(base, lean=-8.0, look=32.0, sway=6.0, legs=LEG(24, 58, 44, -4, 30, 48),
                arms={"left": ((0.58, 0.48, 0.16), (0.62, 0.55, 0.30), 14.0),
                      "right": ((-0.16, 0.93, 0.33), (-0.08, 0.95, 0.30), 24.0)})
    k_top2 = key(base, lean=-6.0, look=30.0, sway=-4.0, legs=LEG(32, 72, 44, 2, 38, 46),
                 arms={"left": ((0.66, 0.20, 0.30), (0.52, 0.50, 0.62), 16.0),
                       "right": ((-0.30, 0.86, 0.38), (-0.10, 0.70, 0.72), 28.0)})
    k_open = key(base, lean=-12.0, look=40.0, sway=10.0, legs=LEG(30, 66, 45, -6, 26, 50),
                 arms={"left": ((0.76, -0.34, -0.20), (0.70, -0.56, -0.12), 24.0),
                       "right": ((-0.46, 0.84, 0.25), (-0.34, 0.90, 0.22), 30.0)})
    k_reach = key(base, lean=-10.0, look=46.0, sway=8.0, legs=LEG(16, 48, 45, -8, 36, 46),
                  arms={"left": ((0.70, -0.50, -0.28), (0.58, -0.72, -0.18), 20.0),
                        "right": ((-0.10, 0.88, 0.46), (-0.05, 0.90, 0.42), 36.0)})
    k_hold = key(base, lean=-8.0, look=42.0, sway=4.0, legs=LEG(8, 42, 45, 8, 54, 44),
                 arms={"left": ((0.68, -0.40, -0.10), (0.56, -0.62, 0.02), 18.0),
                       "right": ((-0.14, 0.86, 0.48), (-0.12, 0.80, 0.56), 30.0)})
    k_reach2 = key(base, lean=-11.0, look=48.0, sway=7.0, legs=LEG(20, 56, 45, -10, 30, 46),
                   arms={"left": ((0.72, -0.46, -0.20), (0.62, -0.66, -0.10), 22.0),
                         "right": ((-0.08, 0.90, 0.42), (-0.02, 0.93, 0.36), 38.0)})
    hang = fc.Keys([(OFF, k_launch), (OFF + 0.34, k_rise), (TOP, k_top), (TOP + 0.40, k_top2),
                    (TL["ring"] + 0.16, k_open), (TL["sun"] + 0.25, k_reach), (TL["sunFull"] + 0.5, k_hold),
                    (TL["condense"] + 0.1, k_reach2)], a=0.12)

    def alive(L, t):
        """While she hangs, something always moves: her back sways, the air goes through her arms, her legs change
        places slowly (slow waves, each its own)."""
        w = ease((t - TOP + 0.3) / 0.5) * (1 - ease((t - TL["condense"]) / 0.25))
        if w <= 1e-3:
            return L
        L = dict(L)
        wave = lambda hz, ph: math.sin(2 * math.pi * hz * t + ph) * w
        L["spine"] = L["spine"] @ rx(math.radians(2.5 * wave(0.42, 0.0)))
        L["chest"] = L["chest"] @ ry(math.radians(2.0 * wave(0.31, 1.0)))
        L["leftUpperArm"] = L["leftUpperArm"] @ rz(math.radians(5.0 * wave(0.50, 0.5)))
        L["rightUpperArm"] = L["rightUpperArm"] @ rz(math.radians(4.0 * wave(0.45, 2.1)))
        L["leftLowerLeg"] = L["leftLowerLeg"] @ rx(math.radians(7.0 * wave(0.36, 0.0)))
        L["rightLowerLeg"] = L["rightLowerLeg"] @ rx(math.radians(7.0 * wave(0.36, math.pi)))
        return L

    def upright(L, deg):
        """Her back stood up `deg` degrees (her hips and legs stay): the slam's dive forward, held off in the air."""
        if abs(deg) < 0.01:
            return L
        L = dict(L)
        for b_, part in (("spine", 0.4), ("chest", 0.3), ("upperChest", 0.3)):
            L[b_] = L[b_] @ rx(math.radians(-deg * part))
        return L

    # ---- the fall: Area Attack's wind-up and slam over her legs in the air
    hit_low = TL["impact"] + 0.03                                       # her palms at the ground just after it lands
    land_guess = hit_low - LOW_AFTER

    def fall_warp(t_touch):
        t_low = t_touch + LOW_AFTER
        return mc.mono([(TL["condense"], 0.80), (TL["condense"] + 0.30, 1.00), (TL["fall"], 1.06), (t_touch, 1.30),
                        (t_low, 1.40), (t_low + HOLD_LOW, 1.50), (t_low + HOLD_LOW + RISE, 2.0),
                        (t_low + HOLD_LOW + RISE + SETTLE[0], 2.45)])

    tuck = LEG(36, 82, 40, 14, 72, 42)                                 # (drawn up as she winds up)
    # her legs reaching for the ground as she comes down: each toe kept over the spot it comes down on (where that foot
    # stands), as low under her hip as her leg reaches, on its toes; the toe further from under its hip (her right,
    # behind) comes down a moment after the other
    leg_len = {s: (sk.length(f"{s}LowerLeg") + sk.length(f"{s}Foot") + sk.length(f"{s}Toes")) * REACH_LEG for s in SIDES}
    tip_R = {s: mc.foot_turned(s, mc.IDLE_YAW[s], REACH_TIP) for s in SIDES}

    def reach_feet(L, hips, tip=None):
        _, P = mj.fk(L, hips)
        out = {}
        for s in SIDES:
            hip, spot = P[f"{s}UpperLeg"], mc.IDLE_TOE[s]
            far = math.hypot(spot[0] - hip[0], spot[2] - hip[2])
            y = max(GROUND, hip[1] - math.sqrt(max(0.0, leg_len[s] ** 2 - far * far)))
            Rf = tip_R[s] if tip is None else mc.foot_turned(s, mc.IDLE_YAW[s], tip)
            out[s] = (np.array([spot[0], y, spot[2]]), Rf, None)
        return out

    def reached(L, hips, tip=None):
        was = settle.short
        Lr, _ = settle(Pose(L, hips, reach_feet(L, hips, tip)))
        settle.short = was                                             # (out of reach in the air: not a shortfall)
        return Lr

    def lift(t, t_touch=None):
        """How high her hips are over where they were as she left the ground (m)."""
        if t <= OFF:
            return 0.0
        if t <= TOP:
            return hermite(0.0, v_off, U, 0.0, TOP - OFF, t - OFF)
        bob = BOB[0] * math.sin(2 * math.pi * BOB[1] * (t - TOP)) * ease((t - TOP) / 0.5) * (1 - ease((t - TL["condense"]) / 0.3))
        if t <= TL["fall"]:
            return U + bob + DRAW * ease((t - TL["condense"]) / (TL["fall"] - TL["condense"] - 0.1))
        s = t - TL["fall"]
        kick = KICK * (s - 0.06 + 0.06 * math.exp(-s / 0.06))            # (the throw comes on over a few hundredths)
        return U + DRAW - kick - 0.5 * G_LIB * HEAVY * s * s

    def air(t, t_touch):
        p = hang.at(t)
        p = Pose(alive(p.L, t), p.hips, {})
        k_p = 1.0 - ease((t - OFF) / PUSH)
        if k_p > 1e-3:
            # pushed off: her legs straight down over where her feet stood, her toes last off the ground (they leave
            # straight up, never slid), then into the hang's
            h = h_off + np.array([0.0, lift(t), 0.0])
            Lr = reached(p.L, h, tip=PUSH_TIP * ease((t - OFF + 0.08) / 0.12))
            L = dict(p.L)
            for b_ in LEG_BONES:
                L[b_] = slerp_m(p.L[b_], Lr[b_], k_p)
            p = Pose(L, p.hips, {})
        if t >= TL["condense"]:
            fw = fall_warp(t_touch)
            q = aa.at(fw(t))
            w = ease((t - TL["condense"]) / 0.22)
            L = dict(p.L)
            for b_ in UPPER:
                L[b_] = slerp_m(p.L[b_], q.L[b_], w)
            k_t = ease((t - TL["condense"]) / 0.3)
            for b_ in LEG_BONES:
                L[b_] = slerp_m(p.L[b_], tuck[b_], k_t)
            h = h_off + np.array([0.0, lift(t), 0.0])
            if t >= TL["fall"]:
                L = upright(L, FALL_UPRIGHT * ease((t - TL["fall"]) / 0.06))
                k_r = ease((t - TL["fall"]) / max(0.05, t_touch - TL["fall"] - 0.02))
                Lr = reached(L, h)
                for b_ in LEG_BONES:
                    L[b_] = slerp_m(L[b_], Lr[b_], k_r)
            return Pose(L, h, {})
        h = h_off + np.array([0.0, lift(t), 0.0])
        return Pose(p.L, h, {})

    def lowest_toe(q):
        _, P = mj.fk(q.L, q.hips)
        return min(P[f"{s}Toes"][1] for s in SIDES)

    # her toes down: found with her legs as they then are, a few times over
    t_touch = land_guess
    for _ in range(4):
        t = TL["fall"]
        while lowest_toe(air(t, t_touch)) > GROUND and t < TL["fall"] + 0.6:
            t += 1.0 / 600
        t_touch = t
    t_low = t_touch + LOW_AFTER
    fw = fall_warp(t_touch)
    touch = air(t_touch, t_touch)
    v_touch = (lift(t_touch) - lift(t_touch - dt_)) / dt_
    _, P_touch = mj.fk(touch.L, touch.hips)
    touch_toes = {s: P_touch[f"{s}Toes"].copy() for s in SIDES}

    def landed(t):
        """On the ground again: Area Attack on her feet, her hips from where they touched taken down into its crouch."""
        q = aa.at(fw(t))
        q = Pose(upright(q.L, FALL_UPRIGHT * (1 - ease((t - t_touch) / (t_low - t_touch)))), q.hips, q.feet)
        if t < t_low:
            low = aa.at(fw(t_low)).hips
            y = hermite(float(touch.hips[1]), v_touch, float(low[1]), 0.0, t_low - t_touch, t - t_touch)
            hx = touch.hips + (q.hips - touch.hips) * ease((t - t_touch) / (t_low - t_touch))
            q = Pose(q.L, np.array([hx[0], y, hx[2]]), q.feet)
            # her legs from reaching into the crouch's, her arms on with the slam; a toe not yet down comes down
            feet = {}
            for s_ in SIDES:
                toe, Rf, pole = q.feet[s_]
                up = max(0.0, float(touch_toes[s_][1]) - GROUND) * (1 - ease((t - t_touch) / 0.07))
                feet[s_] = (toe + np.array([0.0, up, 0.0]), slerp_m(tip_R[s_], Rf, ease((t - t_touch) / 0.08)), pole)
            q = Pose(q.L, q.hips, feet)
            q = blend(Pose(touch.L, q.hips, q.feet), q, ease((t - t_touch) / 0.06))
        return mc.look_ahead(mc.open_hands(q, 0.85, 0.85), most=40.0)

    stand_at = t_low + HOLD_LOW + RISE + SETTLE[0]
    dur = round(stand_at + 0.10, 3)

    def pose(t):
        if t < OFF - 0.06:
            p = opening(t)
        elif t < OFF + 0.08:
            p = blend(opening(min(t, OFF)), air(t, t_touch), ease((t - (OFF - 0.06)) / 0.14))
        elif t < t_touch:
            p = mc.open_hands(air(t, t_touch), 0.85, 0.85)
        else:
            p = landed(t)
        return blend(p, IDLE, ease((t - (stand_at - SETTLE[1])) / SETTLE[1]))

    frames = frames_of(pose, dur)

    def mid_palm(t):
        p = pose(t)
        q = (fc.palm_at(p, "left") + fc.palm_at(p, "right")) / 2
        return [round(float(v) / HH, 4) for v in q]

    def mid_feet(p):
        _, P = mj.fk(p.L, p.hips)
        q = np.mean([P[f"{s}Toes"] for s in SIDES], axis=0)
        return [round(float(q[0]) / HH, 4), 0.0, round(float(q[2]) / HH, 4)]

    # the moment her palms come down lowest in the slam: what is made of it is made then (the page's `slam` beat)
    t_slam = min((TL["lances"] - 0.20 + i / 120 for i in range(int(0.5 * 120))),
                 key=lambda t: float((fc.palm_at(pose(t), "left") + fc.palm_at(pose(t), "right"))[1]))
    marks = {"dur": dur, "again": round(t_low + HOLD_LOW, 3),
             "beats": {"slam": round(t_slam, 3), "takeoff": OFF, "hang": round(TOP, 3), "fall": TL["fall"],
                       "land": round(t_touch, 3)},
             "gather": mid_palm(GATHER_AT), "slam": mid_palm(TL["lances"]),
             "feetOff": mid_feet(pose(OFF - 0.07)), "feetDown": mid_feet(pose(t_touch))}

    # ---- what it comes to: heights, times, how far a foot on the ground moves in a frame
    _, P_t = mj.fk(touch.L, touch.hips)
    print(f"fc_u: {dur:.2f} s, {len(frames)} frames at {FPS} a second")
    print(f"   up off her toes {OFF:.2f} s at {v_off:.2f} m/s; at the top {TOP:.2f} s, her hips {U:.2f} m up (+ bob {BOB[0]:.2f})")
    print(f"   thrown down {TL['fall']:.2f} s; toes down {t_touch:.3f} s at {-v_touch:.1f} m/s; lowest {t_low:.3f} s "
          f"(the sun lands {TL['impact']:.2f}); she may act again {marks['again']:.2f} s; standing {stand_at:.2f} s")
    for s in SIDES:
        d = P_t[f"{s}Toes"] - mc.IDLE_TOE[s]
        print(f"   her {s} toe as it touches: {d[0] * 1000:+.0f} mm aside, {d[2] * 1000:+.0f} mm ahead of where it stands")
    slide = 0.0
    prev = None
    for i, (L, h) in enumerate(frames):
        t = i / FPS
        _, P = mj.fk(L, h)
        on = (t < OFF - 0.08) or (t > t_low)
        cur = {s: P[f"{s}Toes"].copy() for s in SIDES}
        if prev is not None and on and prev[1]:
            slide = max(slide, max(np.linalg.norm((cur[s] - prev[0][s])[[0, 2]]) for s in SIDES))
        prev = (cur, on)
    print(f"   a foot on the ground moves at most {slide * 1000:.1f} mm in a frame; feet short of where they are put by "
          f"{settle.short * 1000:.0f} mm at most")
    lows = min(h[1] for _, h in frames)
    print(f"   hips lowest {lows:.3f} m (standing {IDLE_Y:.3f}), highest {max(h[1] for _, h in frames):.3f} m")
    return {"fc_u": frames}, {"fc_u": marks}


def main():
    clips, marks = build()
    anim = {"fps": FPS, "forwardYaw": 3.1416, "hipsBone": "J_Bip_C_Hips", "hipsUnit": "hipsHeight",
            "clips": {name: baked(frames) for name, frames in clips.items()}}
    for c in anim["clips"].values():            # (to three places: a quaternion's part to 0.0005, under a tenth of a degree)
        c["tracks"] = {b: [round(x, 3) + 0.0 for x in v] for b, v in c["tracks"].items()}
        c["hips"] = [round(x, 3) + 0.0 for x in c["hips"]]
    body = {"fps": FPS, "time": TL, "clips": marks}
    head = ("// sunfall-anim.js: written by tools/make-sunfall-anim.py; do not edit by hand.\n"
            "// Her body for ☀️ ตะวันถล่ม (vfx-sunfall.js) in the VFX gym (vfx-gym.html), for VRoid bones: Mixamo's\n"
            "// \"Standing 2H Cast Spell 01\" and \"Standing 2H Magic Area Attack 01\" (Adobe: free to use in this game, not\n"
            "// CC0), posed again for her, and her hang in the air made in code; timed to SUNFALL_TIME. Hips path in hips\n"
            "// heights. SUNFALL_BODY: how long it is (dur), when she may act again (again), the beats of her move (beats:\n"
            "// s from the press: slam, takeoff, hang, fall, land), and where her palms are as the power gathers in them (gather) and as she slams them\n"
            "// down (slam), and the middle of her feet as they leave the ground (feetOff) and come down (feetDown): her\n"
            "// left, up, ahead from her root, in hips heights.\n")
    path = os.path.join(REPO, "sunfall-anim.js")
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(head + "export const CHARACTER_ANIM = " + json.dumps(anim, separators=(",", ":")) + ";\n"
                 + "export const SUNFALL_BODY = " + json.dumps(body, separators=(",", ":")) + ";\n")
    print(f"wrote {path} ({os.path.getsize(path) // 1024} KB)")


if __name__ == "__main__":
    main()
