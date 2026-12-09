#!/usr/bin/env python3
"""Make new Mixamo-based AAA anime Ice attack animations into ice-trial-anim.js
for standalone visual review on ice-anim.html (before wiring into vfx-gym.html).

Asked for on 9 Dec 2026: brand-new AAA Ice animations, distinct from both Water and
Fire, matching the full main Ice skill kit in vfx-gym.html (4-beat combo + 5-shot
volley + held rune-lance charge/release + swipe-up rune rain):

  it_1          <- Standing_Melee_Attack_Horizontal   Combo 1/4: crisp horizontal frost sweep R->L (1 crystal)
  it_2          <- Standing_Melee_Attack_Downward     Combo 2/4: high overhead vertical frost cleave (2 crystals)
  it_3          <- Standing_Melee_Attack_360_High     Combo 3/4: full 360-deg spinning frost cast (3 crystals + wave)
  it_4          <- Standing_2H_Magic_Area_Attack_02   Combo 4/4: low gather -> soaring wide-arm thorn eruption
  it_v          <- Standing_Melee_Combo_Attack_Ver._2 Volley 5 (รัว 5 ศร): rapid R/L/R/L slash barrage + 2H blast finisher
                     + Standing_2H_Magic_Attack_04
  it_charge_in  <- Wide_Arm_Spell_Casting             Charge entry: sweeps arms open into sovereign rune stance
  it_charge     <- Wide_Arm_Spell_Casting             Charge loop: hovering wide-arm crystalline poise (seamless loop)
  it_release    <- Standing_2H_Magic_Attack_01        Charge release (💠 หอกรูน): snaps twin palms forward to fire lance
  it_rain       <- Standing_2H_Cast_Spell_01          Swipe up (🌧️ ฝนรูน): dips low & soars both hands skyward

Usage (from repo root; needs numpy + Mixamo VRMA files in assets/animations/mixamo/ which is gitignored):
  node tools/mixamo-to-vrma.mjs assets/animations/mixamo assets/animations/mixamo/*.fbx
  python3 tools/make-ice-trial-anim.py
"""
import importlib.util
import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from vrma_pose import REPO, quat_of, rx, ry, rz, slerp_m, unit  # noqa: E402


def _tool(name, file):
    spec = importlib.util.spec_from_file_location(name, os.path.join(HERE, file))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


fc = _tool("fire_casts", "make-fire-casts-anim.py")
mc, mj = fc.mc, fc.mj
bake_mod = mc.bake_mod
sk, HH = mc.sk, mc.HH
SIDES = mc.SIDES
Pose, blend, settle, ease, bump, mono = mc.Pose, mc.blend, mc.settle, mc.ease, mc.bump, mc.mono
open_hands, look_ahead, lean = mc.open_hands, mc.look_ahead, mc.lean
IDLE, GROUND, IDLE_TOE, IDLE_YAW = fc.IDLE, mc.GROUND, mc.IDLE_TOE, mc.IDLE_YAW
aim_arm, palm, twist, palm_at = fc.aim_arm, fc.palm, fc.twist, fc.palm_at

FPS = 60
IDLE_Y = float(IDLE.hips[1])

# Exact trigger timings harmonized with vfx-gym.html LEAVES.ice
KIT = dict(
    quick=0.22,
    volley=[0.16 + 0.16 * i for i in range(5)],   # [0.16, 0.32, 0.48, 0.64, 0.80]
    charge_hit=0.20,
    rain_hit=0.36,
)


def frames_of(pose, dur):
    return [settle(pose(i / FPS)) for i in range(int(round(dur * FPS)) + 1)]


def baked(frames, loop=False):
    rot = {b: [] for b in sk.node}
    hips = []
    for L, h in frames:
        for b in sk.node:
            q = quat_of(L[b])
            if rot[b] and np.dot(rot[b][-1], q) < 0:
                q = -q
            rot[b].append(q)
        hips.append(tuple(float(v) for v in h))
    clip = {
        "times": [i / FPS for i in range(len(frames))],
        "rot": {b: [tuple(q) for q in v] for b, v in rot.items()},
        "hips": hips,
        "rest_hips": [0.0, HH, 0.0],
    }
    tracks, hips_flat, n = bake_mod.bake(clip)
    return {
        "duration": round((len(frames) - 1) / FPS, 4),
        "frames": n,
        "loop": loop,
        "speed": 0.0,
        "tracks": tracks,
        "hips": hips_flat,
    }


class GroundedClip:
    """Mixamo standing move planted on fixed foot positions (`base`, default IDLE_TOE) so feet never slide
    and leg length shortfall stays ~0mm. Hips height is clamped safely under the max reach for `base`."""

    def __init__(self, name, ref=0.0, depth=0.75, rise=0.45, sway=0.50, base=None, turn_offset=0.0, max_hips_y=None):
        path = os.path.join(mj.MOCAP, f"{name}.vrma")
        if not os.path.exists(path):
            raise SystemExit(f"no {name}.vrma in {mj.MOCAP}: convert with tools/mixamo-to-vrma.mjs first")
        self.clip = mj.Clip(path)
        L0, h0 = self.clip.at(ref)
        R0, P0 = mj.fk(L0, h0)
        self.c0 = float(h0[1])
        self.depth = depth
        self.rise = rise
        self.sway = sway
        self.turn_offset = turn_offset
        self.tip0 = {s: mj.pitch_of(R0[f"{s}Foot"], s) for s in SIDES}
        self.centre0 = np.mean([P0[f"{s}Toes"] for s in SIDES], axis=0)
        self.base = {
            s: np.array([base[s][0], GROUND, base[s][1]]) if base else IDLE_TOE[s].copy()
            for s in SIDES
        }
        self.centre = np.mean([self.base[s] for s in SIDES], axis=0)
        spread = float(np.linalg.norm(self.base["left"] - self.base["right"]))
        idle_spread = float(np.linalg.norm(IDLE_TOE["left"] - IDLE_TOE["right"]))
        extra_spread = max(0.0, spread - idle_spread)
        auto_cap = IDLE_Y - 0.16 * extra_spread
        self.max_hips_y = min(max_hips_y, auto_cap) if max_hips_y is not None else auto_cap

    def _height(self, y):
        if y <= self.c0:
            hy = IDLE_Y - (self.c0 - y) * self.depth
        else:
            hy = IDLE_Y + (y - self.c0) * self.rise
        return min(self.max_hips_y, hy)

    def at(self, s):
        L, h = self.clip.at(s)
        R, P = mj.fk(L, h)
        feet = {}
        rot_y = ry(math.radians(self.turn_offset)) if abs(self.turn_offset) > 0.01 else None
        for side in SIDES:
            toe = self.base[side].copy()
            yaw = mc.yaw_of(P[f"{side}Toes"] - P[f"{side}Foot"]) + self.turn_offset
            yaw = max(-42.0, min(42.0, yaw))
            tip = max(0.0, mj.pitch_of(R[f"{side}Foot"], side) - self.tip0[side])
            feet[side] = (toe, mc.foot_turned(side, yaw, min(0.55, tip)), None)
        dx = float(h[0] - self.centre0[0]) * self.sway
        dz = float(h[2] - self.centre0[2]) * self.sway
        if rot_y is not None:
            v = rot_y @ np.array([dx, 0.0, dz])
            dx, dz = float(v[0]), float(v[2])
        hips = np.array([self.centre[0] + dx, self._height(float(h[1])), self.centre[2] + dz])
        La = dict(L)
        if rot_y is not None:
            La["hips"] = rot_y @ La["hips"]
        return Pose(La, hips, feet)


def wrap_move(m, source, before=None, end_pose=IDLE, after=None):
    warp = mono(m["warp"])
    leave = m.get("leave")
    enter = m.get("enter", 0.10)

    def pose(t):
        p = source(warp(t), t)
        if before is not None and enter > 0:
            p = blend(before, p, ease(t / enter))
        if after:
            p = after(p, t)
        if leave and end_pose is not None:
            p = blend(p, end_pose, ease((t - leave[0]) / (leave[1] - leave[0])))
        return p

    return pose


def check_clip(name, frames, is_air=None):
    """Measure max bone delta/frame (deg), max foot slide/frame when grounded (mm), min toe height, and NaN guard."""
    max_deg = 0.0
    max_bone = ""
    max_slide = 0.0
    min_toe = 9.0
    prev_L = None
    prev_toes = None
    for i, (L, h) in enumerate(frames):
        if np.any(np.isnan(h)):
            raise ValueError(f"{name} frame {i}: NaN in hips!")
        for b, m in L.items():
            if np.any(np.isnan(m)):
                raise ValueError(f"{name} frame {i} {b}: NaN!")
        if prev_L is not None:
            for b in L:
                if any(f in b for f in ("Thumb", "Index", "Middle", "Ring", "Little")):
                    continue
                qa, qb = quat_of(prev_L[b]), quat_of(L[b])
                d = min(1.0, abs(float(np.dot(qa, qb))))
                deg = 2.0 * math.degrees(math.acos(d))
                if deg > max_deg:
                    max_deg = deg
                    max_bone = b
        _, P = mj.fk(L, h)
        toes = {s: P[f"{s}Toes"].copy() for s in SIDES}
        min_toe = min(min_toe, float(toes["left"][1]), float(toes["right"][1]))
        air = is_air(i / FPS) if is_air else False
        if prev_toes is not None and not air and not (is_air and is_air((i - 1) / FPS)):
            for s in SIDES:
                if toes[s][1] < GROUND + 0.05 and prev_toes[s][1] < GROUND + 0.05:
                    sl = float(np.linalg.norm((toes[s] - prev_toes[s])[[0, 2]]))
                    if sl > max_slide:
                        max_slide = sl
        prev_L = L
        prev_toes = toes
    return max_deg, max_bone, max_slide * 1000.0, min_toe


def build():
    clips, marks, notes = {}, {}, []

    def at_of(pose, t, side):
        if side == "B":
            q = (palm_at(pose(t), "left") + palm_at(pose(t), "right")) * 0.5
        else:
            q = palm_at(pose(t), {"L": "left", "R": "right"}.get(side, side))
        return [round(float(v) / HH, 4) for v in q]

    def done(name, m, pose, dur=None, loop=False, extra=None, is_air=None):
        settle.short = 0.0
        dur = dur or m.get("dur") or m["leave"][1]
        frames = frames_of(pose, dur)
        if loop:
            frames[-1] = frames[0]
        max_deg, max_bone, max_slide, min_toe = check_clip(name, frames, is_air=is_air)
        clips[name] = (frames, loop)
        mk = {"dur": round(dur, 4)}
        if "hand" in m:
            mk["hand"] = m["hand"]
        for k in ("hit", "cancel", "again", "fx"):
            if k in m:
                mk[k] = m[k]
        if extra:
            mk.update(extra)
        marks[name] = mk
        low = min(h[1] for _, h in frames)
        high = max(h[1] for _, h in frames)
        print(
            f"  {name:<14} {dur:.2f}s ({len(frames):3d}f) | hips {low:.3f}..{high:.3f} | "
            f"short={settle.short*1000:4.1f}mm slide={max_slide:4.1f}mm toe={min_toe:.3f} | "
            f"maxStep={max_deg:4.1f}° ({max_bone})"
        )
        return frames

    # =========================================================================
    # 1. Combo Beat 1 (it_1): Standing_Melee_Attack_Horizontal
    # Coils right shoulder crisp & slings right open palm horizontally R->L!
    # =========================================================================
    M1 = dict(
        src="Standing_Melee_Attack_Horizontal",
        warp=[(0.00, 0.44), (0.09, 0.58), (0.22, 0.90), (0.34, 1.08), (0.58, 1.56), (0.82, 2.00)],
        enter=0.11, leave=(0.48, 0.82), hit=0.22, cancel=0.34, fx=0.14, hand="R",
    )
    s1 = GroundedClip(M1["src"], ref=0.0, depth=0.65, sway=0.45, turn_offset=-14.0)

    def pose1(s, t):
        p = s1.at(s)
        k = bump(t, 0.08, 0.21, 0.34, 0.54)
        p = aim_arm(p, "right", 0.16 * k, drop=0.04)
        p = palm(p, "right", 0.52 * k, angle=44.0)
        p = open_hands(p, 0.55 + 0.30 * bump(t, 0.05, 0.20, 0.42, 0.65), 0.72 + 0.25 * k)
        return look_ahead(p, most=32.0)

    p1 = wrap_move(M1, pose1, before=IDLE)
    done("it_1", M1, p1, extra={"at": at_of(p1, M1["hit"], "R"), "src": M1["src"]})
    cut1 = p1(M1["cancel"])

    # =========================================================================
    # 2. Combo Beat 2 (it_2): Standing_Melee_Attack_Downward
    # Flows out of it_1 follow-through -> lifts high overhead & cleaves straight down!
    # =========================================================================
    M2 = dict(
        src="Standing_Melee_Attack_Downward",
        warp=[(0.00, 0.42), (0.11, 0.66), (0.22, 0.82), (0.35, 0.96), (0.58, 1.48), (0.84, 2.02)],
        enter=0.13, leave=(0.50, 0.84), hit=0.22, cancel=0.35, fx=0.14, hand="R",
    )
    s2 = GroundedClip(M2["src"], ref=0.0, depth=0.72, sway=0.45, turn_offset=-10.0, max_hips_y=0.84)

    def pose2(s, t):
        p = s2.at(s)
        k = bump(t, 0.10, 0.22, 0.36, 0.56)
        p = aim_arm(p, "right", 0.20 * k, drop=0.05)
        p = palm(p, "right", 0.55 * k, angle=46.0)
        p = open_hands(p, 0.52 + 0.30 * k, 0.75 + 0.22 * k)
        return look_ahead(p, most=32.0)

    p2 = wrap_move(M2, pose2, before=cut1)
    done("it_2", M2, p2, extra={"at": at_of(p2, M2["hit"], "R"), "src": M2["src"]})
    cut2 = p2(M2["cancel"])

    # =========================================================================
    # 3. Combo Beat 3 (it_3): Standing_Melee_Attack_360_High
    # Full 360-deg spinning frost sweep! Preserves natural mocap legwork during spin
    # (zero backward knee/foot twist), plants feet cleanly into IDLE_TOE on recovery,
    # anchors height above GROUND, and exports root lunge path.
    # =========================================================================
    M3 = dict(
        src="Standing_Melee_Attack_360_High",
        warp=[(0.00, 0.22), (0.14, 0.48), (0.30, 0.76), (0.46, 1.02), (0.60, 1.16), (0.82, 1.46), (1.08, 1.90)],
        enter=0.14, leave=(0.66, 1.08), hit=0.46, cancel=0.62, fx=0.36, hand="R",
    )
    spin_clip = mj.Clip(os.path.join(mj.MOCAP, f"{M3['src']}.vrma"))
    _, spin_h0 = spin_clip.at(0.22)
    spin_c0 = float(spin_h0[1])
    spin_rot = ry(math.radians(8.0))
    warp3 = mono(M3["warp"])
    _R_idle, _ = mj.fk(IDLE.L, IDLE.hips)
    IDLE_TIP = {side: mj.pitch_of(_R_idle[f"{side}Foot"], side) for side in SIDES}

    def _raw_spin(s, t):
        L, h = spin_clip.at(s)
        La = dict(L)
        La["hips"] = spin_rot @ La["hips"]
        hy = min(0.84, IDLE_Y - (spin_c0 - float(h[1])) * 0.68)
        hips = np.array([0.0, hy, 0.0], dtype=float)
        _, P = mj.fk(La, hips)
        low_t = min(float(P["leftToes"][1]), float(P["rightToes"][1]))
        if low_t < GROUND + 0.004:
            hips[1] += (GROUND + 0.004) - low_t
        # Once facing forward again (t >= 0.48), guide feet smoothly to IDLE_TOE so cut3 chains with zero snap
        if t >= 0.48:
            u_land = ease((t - 0.48) / 0.18)
            R, P = mj.fk(La, hips)
            feet = {}
            for side in SIDES:
                fk_toe = P[f"{side}Toes"].copy()
                toe = fk_toe * (1.0 - u_land) + IDLE_TOE[side] * u_land
                if 0.0 < u_land < 1.0:
                    toe[1] = max(GROUND, toe[1]) + 0.03 * math.sin(math.pi * u_land)
                else:
                    toe[1] = max(GROUND, toe[1])
                yaw_fk = mc.yaw_of(P[f"{side}Toes"] - P[f"{side}Foot"])
                yaw = yaw_fk * (1.0 - u_land) + IDLE_YAW[side] * u_land
                tip_fk = mj.pitch_of(R[f"{side}Foot"], side) - IDLE_TIP[side]
                tip = tip_fk * (1.0 - u_land)
                Rf = mc.foot_turned(side, yaw, tip)
                feet[side] = (toe, R[f"{side}Foot"] if u_land < 0.01 else slerp_m(R[f"{side}Foot"], Rf, min(1.0, u_land * 1.4)), None)
            hips[1] = min(hips[1], 0.845)
        else:
            feet = {}
        p = Pose(La, hips, feet)
        k = bump(t, 0.34, 0.46, 0.62, 0.78)
        p = palm(p, "right", 0.50 * k, angle=42.0)
        p = open_hands(p, 0.62 + 0.26 * k, 0.72 + 0.25 * k)
        if t > M3["hit"] - 0.08:
            p = look_ahead(p, most=36.0)
        return p

    p3 = wrap_move(M3, _raw_spin, before=cut2)
    path3 = []
    n3 = int(round(M3["leave"][1] * FPS)) + 1
    h_start = spin_clip.at(warp3(0.0))[1]
    h_end_s = warp3(M3["leave"][0])
    for i in range(n3):
        t_i = i / FPS
        s_i = min(warp3(t_i), h_end_s)
        h_i = spin_clip.at(s_i)[1]
        dz = max(0.0, float(h_i[2] - h_start[2])) * 0.75
        if t_i > M3["leave"][0]:
            u_back = ease((t_i - M3["leave"][0]) / (M3["leave"][1] - M3["leave"][0]))
            dz *= (1.0 - 0.15 * u_back)
        path3 += [0.0, round(dz / HH, 4)]

    done("it_3", M3, p3, is_air=lambda t: t < 0.64,
         extra={"at": at_of(p3, M3["hit"], "R"), "path": path3, "src": M3["src"]})
    cut3 = p3(M3["cancel"])

    # =========================================================================
    # 4. Combo Beat 4 (it_4): Standing_2H_Magic_Area_Attack_02
    # Deep low gather at chest -> explosive soaring wide-arm twin burst (half-moon ice thorns!)
    # =========================================================================
    M4 = dict(
        src="Standing_2H_Magic_Area_Attack_02",
        warp=[(0.00, 0.72), (0.18, 1.18), (0.34, 1.54), (0.50, 1.82), (0.72, 2.24), (0.94, 2.66), (1.22, 3.12)],
        enter=0.16, leave=(0.82, 1.22), hit=0.50, again=0.90, fx=0.34, hand="B",
    )
    c4_stance = {"left": (0.14, 0.10), "right": (-0.16, -0.10)}
    s4 = GroundedClip(M4["src"], ref=0.0, depth=0.72, rise=0.55, sway=0.50, base=c4_stance, turn_offset=12.0, max_hips_y=0.82)

    def pose4(s, t):
        p = s4.at(s)
        k = bump(t, 0.36, 0.50, 0.72, 0.92)
        p = aim_arm(p, "left", 0.14 * k, drop=0.02)
        p = aim_arm(p, "right", 0.14 * k, drop=0.02)
        p = palm(p, "left", 0.56 * k, angle=46.0)
        p = palm(p, "right", 0.56 * k, angle=46.0)
        p = open_hands(p, 0.65 + 0.32 * k, 0.65 + 0.32 * k)
        return look_ahead(p, most=32.0)

    p4 = wrap_move(M4, pose4, before=cut3)
    done("it_4", M4, p4, is_air=lambda t: t < M4["enter"] or t > M4["leave"][0],
         extra={"at": at_of(p4, M4["hit"], "B"), "src": M4["src"]})

    # =========================================================================
    # 5. Volley 5 (it_v, รัว 5 ศรน้ำแข็ง):
    # Rapid 4-slash barrage (Standing_Melee_Combo_Attack_Ver._2) flowing into
    # crisp twin-palm 5th ice-bolt finisher (Standing_2H_Magic_Attack_04)!
    # Matches vfx-gym.html LEAVES.ice.volley = [0.16..0.80]
    # =========================================================================
    V_SHOTS = KIT["volley"]
    MV = dict(
        src="Standing_Melee_Combo_Attack_Ver._2",
        warp=[(0.00, 0.55), (0.16, 0.95), (0.32, 1.25), (0.48, 1.56), (0.64, 1.80), (0.88, 2.00)],
        hit=[round(x, 3) for x in V_SHOTS],
        again=1.08, leave=(0.98, 1.38), hand="LR",
    )
    v_stance = {"left": (0.15, 0.14), "right": (-0.18, -0.16)}
    sv_m = GroundedClip("Standing_Melee_Combo_Attack_Ver._2", ref=0.0, depth=0.68, sway=0.40, base=v_stance, turn_offset=12.0, max_hips_y=0.79)
    sv_f = GroundedClip("Standing_2H_Magic_Attack_04", ref=0.0, depth=0.72, sway=0.45, base=v_stance, turn_offset=0.0, max_hips_y=0.79)
    warp_vm = mono(MV["warp"])
    warp_vf = mono([(0.56, 0.72), (0.80, 1.08), (0.98, 1.36), (1.38, 2.85)])

    def pose_v(t):
        pm = sv_m.at(warp_vm(t))
        if t > 0.56:
            pf = sv_f.at(warp_vf(t))
            p = blend(pm, pf, ease((t - 0.56) / 0.18))
        else:
            p = pm
        eL = max(
            bump(t, V_SHOTS[1] - 0.08, V_SHOTS[1], V_SHOTS[1] + 0.04, V_SHOTS[1] + 0.12),
            bump(t, V_SHOTS[2] - 0.08, V_SHOTS[2], V_SHOTS[2] + 0.04, V_SHOTS[2] + 0.12),
            bump(t, V_SHOTS[4] - 0.12, V_SHOTS[4], V_SHOTS[4] + 0.08, V_SHOTS[4] + 0.22),
        )
        eR = max(
            bump(t, V_SHOTS[0] - 0.08, V_SHOTS[0], V_SHOTS[0] + 0.04, V_SHOTS[0] + 0.12),
            bump(t, V_SHOTS[3] - 0.08, V_SHOTS[3], V_SHOTS[3] + 0.04, V_SHOTS[3] + 0.12),
            bump(t, V_SHOTS[4] - 0.12, V_SHOTS[4], V_SHOTS[4] + 0.08, V_SHOTS[4] + 0.22),
        )
        p = aim_arm(p, "left", 0.30 * eL, drop=0.03)
        p = aim_arm(p, "right", 0.30 * eR, drop=0.03)
        p = palm(p, "left", 0.55 * eL, angle=44.0)
        p = palm(p, "right", 0.55 * eR, angle=44.0)
        p = open_hands(p, 0.58 + 0.36 * eL, 0.58 + 0.36 * eR)
        p = look_ahead(p, most=32.0)
        p = blend(IDLE, p, ease(t / 0.12))
        return blend(p, IDLE, ease((t - MV["leave"][0]) / (MV["leave"][1] - MV["leave"][0])))

    v_hands = ("right", "left", "left", "right", "both")
    v_ats = [at_of(pose_v, c, "B" if who == "both" else who[0].upper()) for c, who in zip(V_SHOTS, v_hands)]
    done("it_v", MV, pose_v, is_air=lambda t: t < 0.12 or t > MV["leave"][0],
         extra={"at": v_ats, "hands": ["R", "L", "L", "R", "B"], "src": "Melee_Combo_Ver._2 + Magic_Attack_04"})

    # =========================================================================
    # 6. Held Rune Charge Entry (it_charge_in) + Sovereign Wide-Arm Loop (it_charge)
    #    + Explosive Rune Lance Launch (it_release)
    # Wide_Arm_Spell_Casting -> Standing_2H_Magic_Attack_01
    # =========================================================================
    rune_stance = {"left": (0.13, 0.16), "right": (-0.15, -0.18)}
    sw = GroundedClip("Wide_Arm_Spell_Casting", ref=1.60, depth=0.70, sway=0.35, base=rune_stance, max_hips_y=0.785)

    dur_cl = 1.60
    warp_cl = mono([(0.0, 1.55), (0.8, 1.92), (1.6, 2.22)])

    def _charge_raw(t):
        p = sw.at(warp_cl(t))
        p = palm(p, "left", 0.42, angle=40.0)
        p = palm(p, "right", 0.42, angle=40.0)
        # Calm sovereign hovering breathe within safe IK reach
        p.hips[1] = min(0.785, p.hips[1] - 0.008 + 0.007 * math.sin(2.0 * math.pi * t / dur_cl))
        return look_ahead(open_hands(p, 0.85, 0.85), most=26.0)

    def pose_charge(t):
        p = _charge_raw(t)
        if t > dur_cl - 0.34:
            w = ease((t - (dur_cl - 0.34)) / 0.34)
            p = blend(p, _charge_raw(0.0), w)
        return p

    charge_p0 = pose_charge(0.0)

    MCI = dict(src="Wide_Arm_Spell_Casting", warp=[(0.0, 0.48), (0.20, 0.96), (0.44, 1.55)],
               enter=0.14, dur=0.44)
    warp_ci = mono(MCI["warp"])

    def pose_ci(t):
        p = sw.at(warp_ci(t))
        u = ease(t / MCI["dur"])
        p = palm(p, "left", 0.42 * u, angle=40.0)
        p = palm(p, "right", 0.42 * u, angle=40.0)
        p = open_hands(look_ahead(p, most=30.0), 0.78, 0.78)
        p = blend(IDLE, p, ease(t / MCI["enter"]))
        return blend(p, charge_p0, ease((t - 0.30) / 0.14))

    done("it_charge_in", MCI, pose_ci, dur=MCI["dur"], is_air=lambda t: t < 0.14, extra={"src": MCI["src"]})
    done("it_charge", {"dur": dur_cl}, pose_charge, dur=dur_cl, loop=True, extra={"src": MCI["src"]})

    # Release (💠 หอกรูน): snaps explosively from sovereign wide hold into twin forward palms!
    MCR = dict(
        src="Standing_2H_Magic_Attack_01",
        warp=[(0.00, 1.04), (0.20, 1.32), (0.36, 1.56), (0.60, 1.98), (0.88, 2.48)],
        enter=0.14, leave=(0.52, 0.88), hit=0.20, again=0.48, hand="B",
    )
    sr = GroundedClip(MCR["src"], ref=0.0, depth=0.72, sway=0.45, base=rune_stance, max_hips_y=0.775)

    def pose_cr(s, t):
        p = sr.at(s)
        k = bump(t, 0.06, 0.20, 0.38, 0.58)
        p = aim_arm(p, "left", 0.30 * k, drop=0.02)
        p = aim_arm(p, "right", 0.30 * k, drop=0.02)
        p = palm(p, "left", 0.64 * k, angle=48.0)
        p = palm(p, "right", 0.64 * k, angle=48.0)
        p = open_hands(p, 0.62 + 0.34 * k, 0.62 + 0.34 * k)
        return look_ahead(p, most=32.0)

    pcr = wrap_move(MCR, pose_cr, before=charge_p0)
    done("it_release", MCR, pcr, is_air=lambda t: t > MCR["leave"][0], extra={"at": at_of(pcr, MCR["hit"], "B"), "src": MCR["src"]})

    # =========================================================================
    # 7. Swipe-Up Rune Rain (it_rain, 🌧️ ฝนรูน): Standing_2H_Cast_Spell_01
    # Dips low gathering frost round knees -> soars up raising both hands high overhead!
    # =========================================================================
    MRN = dict(
        src="Standing_2H_Cast_Spell_01",
        warp=[(0.00, 0.56), (0.14, 0.82), (0.36, 1.40), (0.56, 1.58), (0.82, 1.84), (1.12, 2.12)],
        enter=0.14, leave=(0.74, 1.12), hit=0.36, again=0.74, hand="B",
    )
    sm = GroundedClip(MRN["src"], ref=0.0, depth=0.72, rise=0.55, sway=0.40, turn_offset=18.0, max_hips_y=0.88)

    def pose_rn(s, t):
        p = sm.at(s)
        k = bump(t, 0.22, 0.36, 0.58, 0.80)
        p = palm(p, "left", 0.45 * k, angle=36.0)
        p = palm(p, "right", 0.45 * k, angle=36.0)
        p = open_hands(p, 0.72 + 0.24 * k, 0.72 + 0.24 * k)
        return look_ahead(p, most=34.0)

    prn = wrap_move(MRN, pose_rn, before=IDLE)
    done("it_rain", MRN, prn, extra={"at": at_of(prn, MRN["hit"], "B"), "src": MRN["src"]})

    notes.append("//   it_1..it_4   4-beat ice combo (Horizontal sweep -> Overhead cleave -> 360 spin -> Wide-arm thorns)")
    notes.append("//   it_v         5-shot rapid frost slash barrage + 2H finisher")
    notes.append("//   it_charge_*  sovereign wide-arm rune hold & snapping 2H rune-lance release")
    notes.append("//   it_rain      skyward twin-hand rune rain summon")
    return clips, marks, notes


def main():
    print(f"Building Mixamo Ice trial animations at {FPS} fps:")
    clips, marks, notes = build()
    anim = {
        "fps": FPS,
        "forwardYaw": 3.1416,
        "hipsBone": "J_Bip_C_Hips",
        "hipsUnit": "hipsHeight",
        "clips": {name: baked(frames, loop) for name, (frames, loop) in clips.items()},
    }
    for c in anim["clips"].values():
        c["tracks"] = {b: [round(x, 3) + 0.0 for x in v] for b, v in c["tracks"].items()}
        c["hips"] = [round(x, 3) + 0.0 for x in c["hips"]]
    casts = {"fps": FPS, "kit": KIT, "clips": marks}
    head = (
        "// ice-trial-anim.js: written by tools/make-ice-trial-anim.py; do not edit by hand.\n"
        "// New Mixamo-based AAA anime Ice attack animations for trial on ice-anim.html (Adobe Mixamo:\n"
        "// free to use in this game, not CC0), posed again for Vivi's proportions and timed for Ice skills.\n"
        "// Hips path in hips heights.\n"
        + "\n".join(notes) + "\n"
    )
    out = os.path.join(REPO, "ice-trial-anim.js")
    with open(out, "w", encoding="utf-8") as fh:
        fh.write(
            head
            + "export const CHARACTER_ANIM = " + json.dumps(anim, separators=(",", ":")) + ";\n"
            + "export const ICE_TRIAL_CASTS = " + json.dumps(casts, separators=(",", ":")) + ";\n"
        )
    print(f"wrote {out} ({os.path.getsize(out) // 1024} KB)")


if __name__ == "__main__":
    main()
