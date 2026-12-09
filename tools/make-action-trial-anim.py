#!/usr/bin/env python3
"""Synthesize 8 custom AAA-grade 60 fps action-magic & parkour animations from
Quaternius Universal Animation Library 1+2 (100% CC0, assets/animations/vrma/)
into action-trial-anim.js for standalone visual review on action-anim.html.

Combines clip splicing, upper/lower layering, anatomical mirroring, gravity
re-timing, spin/root-motion extraction, and two-bone foot IK on Vivi's
proportions without touching Mixamo, vfx-gym.html, fire-anim.html, or index.html:

  qa_1      <- Sword_Regular_A                 Combo 1/4: arc wave slash (right hand)
  qa_2      <- Sword_Regular_B + Punch_Cross   Combo 2/4: coiled twin-palm cross counter
  qa_3      <- Sword_Regular_C                 Combo 3/4: 360° spinning gale cast (foot-planted root path)
  qa_4      <- Jog_Into_Flip + Sword_Heavy_Combo (2H mirrored slam) + NinjaJump_Land
                                               Combo 4/4: aerial front-flip overhead meteor slam
  qa_dash   <- mirrored Shield_Dash + Sword_Dash
                                               Parkour/Action: explosive lightning dash strike
  qa_slide  <- Slide_Start + Slide_Loop + Slide_Exit
                                               Parkour/Action: power ground slide (ground-cleared & IK exit)
  qa_flip   <- Jog_Into_Flip + NinjaJump_Land  Parkour/Action: athletic front flip vault
  qa_wall   <- NinjaJump_Start + Jump_OffWall_R + NinjaJump_Land
                                               Parkour/Action: 3D right-wall kick & off-wall arc

Usage (from repo root; needs numpy; only uses CC0 files in assets/animations/vrma):
  python3 tools/make-action-trial-anim.py
"""
import importlib.util
import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from vrma_pose import LIB, REPO, quat_of, ry, slerp_m  # noqa: E402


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
aim_arm, palm, palm_at = fc.aim_arm, fc.palm, fc.palm_at

FPS = 60
IDLE_Y = float(IDLE.hips[1])
IDLE_RAW = Pose(dict(IDLE.L), IDLE.hips.copy(), {})
MIRROR_S = np.diag([-1.0, 1.0, 1.0])

UPPER_BONES = (
    {"spine", "chest", "upperChest", "neck", "head"}
    | {f"{s}{p}" for s in SIDES for p in ("Shoulder", "UpperArm", "LowerArm", "Hand")}
    | set(mc.FINGERS)
)
ARM_PARTS = ("Shoulder", "UpperArm", "LowerArm", "Hand")


def mirror_bone_name(b):
    if b.startswith("left"):
        return "right" + b[4:]
    if b.startswith("right"):
        return "left" + b[5:]
    return b


def mirror_pose(p):
    """Anatomically mirror a Pose across YZ plane (det +1 rotations, left<->right)."""
    L = {b: (MIRROR_S @ p.L[mirror_bone_name(b)] @ MIRROR_S) for b in p.L}
    hips = np.array([-float(p.hips[0]), float(p.hips[1]), float(p.hips[2])], dtype=float)
    return Pose(L, hips, {})


def blend_raw(a, b, w):
    """Pure bone-level slerp + hips lerp without forcing IK feet (no 1-frame thigh twist pops)."""
    w = min(1.0, max(0.0, float(w)))
    if w <= 0.0:
        return Pose(dict(a.L), a.hips.copy(), {})
    if w >= 1.0:
        return Pose(dict(b.L), b.hips.copy(), {})
    L = {k: slerp_m(a.L[k], b.L[k], w) for k in a.L}
    return Pose(L, a.hips * (1.0 - w) + b.hips * w, {})


def blend_upper(base_pose, upper_pose, w):
    """Blend upper body & arms from `upper_pose` onto `base_pose`, preserving base hips & legs."""
    w = min(1.0, max(0.0, float(w)))
    if w <= 1e-4:
        return base_pose
    L = dict(base_pose.L)
    for b in UPPER_BONES:
        if b in upper_pose.L:
            L[b] = slerp_m(base_pose.L[b], upper_pose.L[b], w)
    return Pose(L, base_pose.hips, base_pose.feet)


def blend_arm(base_pose, dst_side, src_pose, src_side, w):
    """Layer one arm (+ fingers) from `src_pose[src_side]` onto `base_pose[dst_side]`, mirroring if sides differ."""
    w = min(1.0, max(0.0, float(w)))
    if w <= 1e-4:
        return base_pose
    ref = mirror_pose(src_pose) if dst_side != src_side else src_pose
    L = dict(base_pose.L)
    for p in ARM_PARTS:
        b = f"{dst_side}{p}"
        L[b] = slerp_m(L[b], ref.L[b], w)
    for b in mc.FINGERS:
        if b.startswith(dst_side):
            L[b] = slerp_m(L[b], ref.L[b], w)
    return Pose(L, base_pose.hips, base_pose.feet)


def ik_blend(p, feet, w):
    """Smoothly blend raw pose `p` into its two-bone IK version (avoids 1-frame knee-pole pops)."""
    w = min(1.0, max(0.0, float(w)))
    if w <= 1e-4:
        return Pose(dict(p.L), p.hips.copy(), {})
    if w >= 1.0 - 1e-4:
        return Pose(dict(p.L), p.hips.copy(), feet)
    Ls, hs = settle(Pose(dict(p.L), p.hips.copy(), feet))
    return blend_raw(Pose(p.L, p.hips, {}), Pose(Ls, hs, {}), w)


class GroundedLibClip:
    """Quaternius standing clip planted on fixed IK feet so toes never slide and reach shortfall stays ~0mm."""

    def __init__(self, name, ref=0.0, depth=0.75, rise=0.45, sway=0.50, base=None, turn_offset=0.0, max_hips_y=None):
        path = os.path.join(LIB, f"{name}.vrma")
        if not os.path.exists(path):
            raise SystemExit(f"missing Quaternius clip {path}")
        self.clip = mj.Clip(path)
        L0, h0 = self.clip.at(ref)
        R0, _ = mj.fk(L0, h0)
        self.c0 = float(h0[1])
        self.h0 = np.array([float(h0[0]), float(h0[1]), float(h0[2])], dtype=float)
        self.depth = depth
        self.rise = rise
        self.sway = sway
        self.turn_offset = turn_offset
        self.tip0 = {s: mj.pitch_of(R0[f"{s}Foot"], s) for s in SIDES}
        self.base = {s: np.array([base[s][0], GROUND, base[s][1]]) if base else IDLE_TOE[s].copy()
                     for s in SIDES}
        self.centre = np.mean([self.base[s] for s in SIDES], axis=0)
        spread = float(np.linalg.norm(self.base["left"] - self.base["right"]))
        idle_spread = float(np.linalg.norm(IDLE_TOE["left"] - IDLE_TOE["right"]))
        auto_cap = IDLE_Y - 0.16 * max(0.0, spread - idle_spread)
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
            yaw = max(-45.0, min(45.0, yaw))
            tip = max(0.0, mj.pitch_of(R[f"{side}Foot"], side) - self.tip0[side])
            feet[side] = (toe, mc.foot_turned(side, yaw, min(0.55, tip)), None)
        dx = float(h[0] - self.h0[0]) * self.sway
        dz = float(h[2] - self.h0[2]) * self.sway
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
    clip = {"times": [i / FPS for i in range(len(frames))], "rot": {b: [tuple(q) for q in v] for b, v in rot.items()},
            "hips": hips, "rest_hips": [0.0, HH, 0.0]}
    tracks, hips_flat, n = bake_mod.bake(clip)
    return {"duration": round((len(frames) - 1) / FPS, 4), "frames": n, "loop": loop, "speed": 0.0,
            "tracks": tracks, "hips": hips_flat}


def check_clip(name, frames, is_air=None):
    max_deg = 0.0
    max_bone = ""
    max_slide = 0.0
    min_toe_y = 9.9
    min_hand_y = 9.9
    min_hips_y = 9.9
    prev_L = None
    prev_toes = None
    for i, (L, h) in enumerate(frames):
        if np.any(np.isnan(h)):
            raise ValueError(f"{name} frame {i}: NaN in hips!")
        min_hips_y = min(min_hips_y, float(h[1]))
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
        min_toe_y = min(min_toe_y, float(toes["left"][1]), float(toes["right"][1]))
        min_hand_y = min(min_hand_y, float(P["leftHand"][1]), float(P["rightHand"][1]))
        air = is_air(i / FPS) if is_air else False
        if prev_toes is not None and not air and not (is_air and is_air((i - 1) / FPS)):
            for s in SIDES:
                if toes[s][1] < GROUND + 0.05 and prev_toes[s][1] < GROUND + 0.05:
                    sl = float(np.linalg.norm((toes[s] - prev_toes[s])[[0, 2]]))
                    if sl > max_slide:
                        max_slide = sl
        prev_L = L
        prev_toes = toes
    return {
        "max_deg": max_deg, "max_bone": max_bone, "slide_mm": max_slide * 1000.0,
        "min_hips": min_hips_y, "min_toe": min_toe_y, "min_hand": min_hand_y,
    }


def _zero_horiz(clip_at):
    """Wrap Clip.at(s) zeroing horizontal hips drift."""
    def fn(s):
        L, h = clip_at(s)
        return Pose(dict(L), np.array([0.0, float(h[1]), 0.0], dtype=float))
    return fn


def _measure_pose_feet(p):
    """Measure toe positions, foot yaw, and tip from a given Pose."""
    R_t, P_t = mj.fk(p.L, p.hips)
    toes = {s: P_t[f"{s}Toes"].copy() for s in SIDES}
    yaw = {s: mc.yaw_of(P_t[f"{s}Toes"] - P_t[f"{s}Foot"]) for s in SIDES}
    tip = {s: max(0.0, mj.pitch_of(R_t[f"{s}Foot"], s)) for s in SIDES}
    base = {s: np.array([toes[s][0], GROUND, toes[s][2]]) for s in SIDES}
    return toes, base, yaw, tip


def _step_to_idle_feet(land_base, touch_yaw, touch_tip, t, t_land, t_rise_start, t_end, step_lift=0.075):
    """Rock-steady planted feet during absorb, then clean lifted step back to IDLE_TOE."""
    u_down = ease((t - t_land) / 0.06)
    u_rise = ease((t - t_rise_start) / max(0.05, t_end - t_rise_start))
    feet = {}
    for s in SIDES:
        toe = land_base[s] * (1.0 - u_rise) + IDLE_TOE[s] * u_rise
        if 0.0 < u_rise < 1.0:
            far = float(np.linalg.norm(IDLE_TOE[s] - land_base[s]))
            if far > 0.04:
                toe[1] += min(step_lift, 0.30 * far) * math.sin(math.pi * u_rise)
        yaw = touch_yaw[s] * (1.0 - u_rise) + IDLE_YAW[s] * u_rise
        tip = touch_tip[s] * (1.0 - u_down)
        feet[s] = (toe, mc.foot_turned(s, yaw, tip), None)
    return feet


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
        st = check_clip(name, frames, is_air=is_air)
        clips[name] = (frames, loop)
        mk = {"dur": round(dur, 4)}
        if "hand" in m:
            mk["hand"] = m["hand"]
        for k in ("hit", "cancel", "again", "fx", "beats"):
            if k in m:
                mk[k] = m[k]
        if extra:
            mk.update(extra)
        marks[name] = mk
        low = min(h[1] for _, h in frames)
        high = max(h[1] for _, h in frames)
        print(f"  {name:<10} {dur:.2f}s ({len(frames):3d}f) | hips {low:.3f}..{high:.3f} | "
              f"short={settle.short*1000:4.1f}mm slide={st['slide_mm']:4.1f}mm | "
              f"minToe={st['min_toe']:.3f} minHand={st['min_hand']:.3f} | "
              f"maxStep={st['max_deg']:4.1f}° ({st['max_bone']})")
        return frames

    # =========================================================================
    # 1. Combo 1/4 (qa_1): Arc Wave Slash — Sword_Regular_A remixed for magic
    # =========================================================================
    M1 = dict(
        src="Sword_Regular_A",
        warp=[(0.00, 0.03), (0.12, 0.13), (0.22, 0.24), (0.34, 0.32), (0.56, 0.40), (0.82, 0.433)],
        enter=0.12, leave=(0.50, 0.82), hit=0.22, cancel=0.34, hand="R",
    )
    s1 = GroundedLibClip("Sword_Regular_A", ref=0.0, depth=0.60, sway=0.42, turn_offset=-12.0, max_hips_y=0.81)

    def pose1(s, t):
        p = s1.at(s)
        k = bump(t, 0.09, 0.21, 0.34, 0.56)
        p = lean(p, -9.0 * k)
        p = aim_arm(p, "right", 0.22 * k, drop=0.02)
        p = palm(p, "right", 0.54 * k, angle=42.0)
        p = open_hands(p, 0.36 * k, 0.30 + 0.65 * k)
        return look_ahead(p, most=32.0)

    p1 = wrap_move(M1, pose1, before=IDLE)
    done("qa_1", M1, p1, extra={"at": at_of(p1, M1["hit"], "R"), "src": "Sword_Regular_A (Arc Slash Remix)"})
    cut1 = p1(M1["cancel"])

    # =========================================================================
    # 2. Combo 2/4 (qa_2): Twin-Palm Cross Counter — Sword_Regular_B + Punch_Cross
    # =========================================================================
    M2 = dict(
        src="Sword_Regular_B + Punch_Cross",
        warp=[(0.00, 0.03), (0.12, 0.16), (0.23, 0.25), (0.35, 0.33), (0.56, 0.45), (0.86, 0.533)],
        enter=0.14, leave=(0.52, 0.86), hit=0.23, cancel=0.35, hand="B",
    )
    s2 = GroundedLibClip("Sword_Regular_B", ref=0.0, depth=0.45, rise=0.20, sway=0.32, turn_offset=6.0, max_hips_y=0.79)
    c_cross = mj.Clip(os.path.join(LIB, "Punch_Cross.vrma"))
    warp2_upper = mono([(0.00, 0.12), (0.23, 0.42), (0.48, 0.72), (0.86, 0.96)])

    def pose2(s, t):
        p = s2.at(s)
        Lu, hu = c_cross.at(warp2_upper(t))
        pu = Pose(dict(Lu), hu)
        k = bump(t, 0.09, 0.22, 0.36, 0.58)
        p = blend_upper(p, pu, 0.45 * k)
        p = lean(p, -8.0 * k)
        p = aim_arm(p, "left", 0.40 * k, drop=-0.06)
        p = aim_arm(p, "right", 0.34 * k, drop=0.02)
        p = palm(p, "left", 0.56 * k, angle=44.0)
        p = palm(p, "right", 0.56 * k, angle=44.0)
        p = open_hands(p, 0.30 + 0.65 * k, 0.30 + 0.65 * k)
        return look_ahead(p, most=34.0)

    p2 = wrap_move(M2, pose2, before=cut1)
    done("qa_2", M2, p2, extra={"at": at_of(p2, M2["hit"], "B"), "src": M2["src"]})
    cut2 = p2(M2["cancel"])
    cut2_raw = Pose(*settle(cut2))

    # =========================================================================
    # 3. Combo 3/4 (qa_3): Spinning Gale Cast — Sword_Regular_C (foot-planted root path)
    # =========================================================================
    M3 = dict(
        src="Sword_Regular_C",
        warp=[(0.00, 0.02), (0.16, 0.16), (0.48, 0.68), (0.64, 0.88), (0.82, 1.22), (1.14, 1.72)],
        enter=0.18, leave=(0.76, 1.14), hit=0.48, cancel=0.62, hand="R",
    )
    c3_clip = mj.Clip(os.path.join(LIB, "Sword_Regular_C.vrma"))
    rx3, rz3 = mc.spin_root(c3_clip)
    s3 = mc.Library("Sword_Regular_C", drift=rx3)
    warp3 = mono(M3["warp"])

    def _pose3_raw(t):
        p = s3.at(warp3(t))
        h_lift = 0.18 * (1.0 - ease(t / 0.25))
        p = Pose(p.L, np.array([p.hips[0], float(p.hips[1]) + h_lift, p.hips[2]]), {})
        k = bump(t, 0.30, 0.47, 0.62, 0.80)
        p = aim_arm(p, "right", 0.34 * k, drop=0.01)
        p = palm(p, "right", 0.52 * k, angle=44.0)
        p = open_hands(p, 0.35 + 0.45 * k, 0.35 + 0.55 * k)
        if t > 0.38:
            p = look_ahead(p, most=36.0)
        return blend_raw(cut2_raw, p, ease(t / M3["enter"]))

    t_plant3 = 0.64
    _, t3_base, t3_yaw, t3_tip = _measure_pose_feet(_pose3_raw(t_plant3))
    t3_base["right"] = np.array([max(-0.34, min(0.0, t3_base["right"][0])), GROUND, max(-0.52, t3_base["right"][2])])
    t3_base["left"] = np.array([max(0.0, min(0.30, t3_base["left"][0])), GROUND, min(0.46, t3_base["left"][2])])

    def pose3(t):
        p = _pose3_raw(t)
        p = blend_raw(p, IDLE_RAW, ease((t - M3["leave"][0]) / (M3["leave"][1] - M3["leave"][0])))
        if t >= t_plant3 - 0.04:
            w_ik = ease((t - (t_plant3 - 0.04)) / 0.14)
            u_rise = ease((t - 0.74) / (M3["leave"][1] - 0.76))
            p = Pose(p.L, np.array([p.hips[0], min(p.hips[1], 0.74 + (IDLE_Y - 0.74) * u_rise), p.hips[2]]), {})
            feet = _step_to_idle_feet(t3_base, t3_yaw, t3_tip, t, t_plant3, 0.74, M3["leave"][1] - 0.02, step_lift=0.08)
            p = ik_blend(p, feet, w_ik)
        return p

    n3 = int(round(M3["leave"][1] * FPS)) + 1
    path3 = []
    for i in range(n3):
        sv = warp3(i / FPS)
        path3 += [round((rx3(sv) - rx3(warp3(0.0))) / HH, 4), round((rz3(sv) - rz3(warp3(0.0))) / HH, 4)]
    done("qa_3", M3, pose3, is_air=lambda t: t < t_plant3 + 0.10 or t > 0.74,
         extra={"at": at_of(pose3, M3["hit"], "R"), "path": path3, "src": "Sword_Regular_C (360° Gale Cast)"})
    cut3 = pose3(M3["cancel"])
    cut3_raw = Pose(*settle(cut3))

    # =========================================================================
    # 4. Combo 4/4 (qa_4): Aerial Flip Meteor Slam (3-Clip Splice)
    #    Jog_Into_Flip (upright by t=0.56s) -> Sword_Heavy_Combo 2H mirrored slam -> NinjaJump_Land
    # =========================================================================
    dur4 = 1.48
    OFF4, APEX4, LAND4, SLAM4 = 0.14, 0.38, 0.84, 0.86
    M4 = dict(
        src="Jog_Into_Flip + Sword_Heavy_Combo (2H) + NinjaJump_Land",
        dur=dur4, hit=SLAM4, again=1.20, hand="B",
        beats={"takeoff": OFF4, "apex": APEX4, "slam": SLAM4, "land": LAND4},
    )
    c_flip = mj.Clip(os.path.join(LIB, "Jog_Into_Flip.vrma"))
    c_hvy = mj.Clip(os.path.join(LIB, "Sword_Heavy_Combo.vrma"))
    flip_zero = _zero_horiz(c_flip.at)
    hvy_zero = _zero_horiz(c_hvy.at)
    land_clip = fc.ClipFeet("NinjaJump_Land", ref=0.14)
    warp4_flip = mono([(0.00, 0.04), (0.14, 0.16), (0.36, 0.48), (0.56, 0.76), (0.68, 0.84)])
    warp4_hvy = mono([(0.50, 2.34), (0.66, 2.48), (0.84, 2.68), (0.98, 2.86)])
    warp4_land = mono([(0.68, 0.06), (0.84, 0.14), (0.98, 0.24), (1.24, 0.62), (1.48, 0.96)])

    def hips_y4(t):
        if t <= OFF4:
            u = ease(t / OFF4)
            return IDLE_Y * (1.0 - 0.14 * math.sin(math.pi * u))
        if t <= LAND4:
            u = (t - OFF4) / (LAND4 - OFF4)
            peak = IDLE_Y + 1.15
            touch_y = 0.64
            base = IDLE_Y * (1.0 - u) + touch_y * u
            return base + (peak - IDLE_Y) * (4.0 * u * (1.0 - u)) ** 0.85
        u = (t - LAND4) / (dur4 - LAND4)
        if u < 0.20:
            k = ease(u / 0.20)
            return 0.64 * (1.0 - k) + 0.56 * k
        k = ease((u - 0.20) / 0.80)
        return 0.56 * (1.0 - k) + IDLE_Y * k

    def hips_xz_arc(t, off, land, dur):
        if t <= off + 0.08:
            w = 1.0 - ease((t - off * 0.6) / (off * 0.6 + 0.08))
        elif t >= land:
            w = ease((t - (land + 0.14)) / max(0.05, dur - (land + 0.14)))
        else:
            w = 0.0
        return float(IDLE.hips[0]) * w, float(IDLE.hips[2]) * w

    def _pose4_raw(t):
        hx, hz = hips_xz_arc(t, OFF4, LAND4, dur4)
        pf = flip_zero(warp4_flip(t))
        ph_raw = hvy_zero(warp4_hvy(t))
        ph = blend_arm(ph_raw, "left", ph_raw, "right", 0.92)
        pl_raw = land_clip.clip.at(warp4_land(t))
        pl = Pose(dict(pl_raw[0]), np.array([hx, hips_y4(t), hz]))

        if t < 0.52:
            p = pf
        elif t < 0.68:
            p = blend_raw(pf, ph, ease((t - 0.52) / 0.16))
        elif t < LAND4 - 0.16:
            p = ph
        else:
            w_leg = ease((t - (LAND4 - 0.16)) / 0.16)
            w_all = ease((t - LAND4) / 0.16)
            p_legs = blend_raw(ph, pl, w_leg)
            p = blend_upper(p_legs, blend_raw(ph, pl, w_all), 1.0)

        p = Pose(dict(p.L), np.array([hx, hips_y4(t), hz], dtype=float), {})
        if t < OFF4:
            p = blend_raw(cut3_raw, p, ease(t / 0.12))
        k_slam = bump(t, 0.56, 0.78, 0.94, 1.15)
        p = palm(p, "left", 0.55 * k_slam, angle=40.0)
        p = palm(p, "right", 0.55 * k_slam, angle=40.0)
        p = open_hands(p, 0.45 + 0.45 * k_slam, 0.45 + 0.45 * k_slam)
        if t > 0.56:
            p = look_ahead(p, most=34.0)
        return blend_raw(p, IDLE_RAW, ease((t - 1.16) / (dur4 - 1.16)))

    _, _, t4_yaw, t4_tip = _measure_pose_feet(_pose4_raw(LAND4))
    t4_base = {"left": np.array([0.16, GROUND, 0.16]), "right": np.array([-0.18, GROUND, -0.24])}

    def pose4(t):
        p = _pose4_raw(t)
        if t >= LAND4:
            w_ik = ease((t - LAND4) / 0.08)
            feet = _step_to_idle_feet(t4_base, t4_yaw, t4_tip, t, LAND4, LAND4 + 0.18, dur4 - 0.02, step_lift=0.075)
            p = ik_blend(p, feet, w_ik)
        return p

    path4 = []
    FAR4 = 1.75
    for i in range(int(round(dur4 * FPS)) + 1):
        t = i / FPS
        if t <= OFF4:
            z = 0.0
        elif t >= LAND4:
            z = FAR4
        else:
            u = (t - OFF4) / (LAND4 - OFF4)
            z = FAR4 * (1.0 - (1.0 - u) ** 1.35)
        path4 += [0.0, round(z, 4)]

    done("qa_4", M4, pose4, dur=dur4,
         is_air=lambda t: t < LAND4 + 0.08 or t > LAND4 + 0.18,
         extra={"at": at_of(pose4, SLAM4, "B"), "path": path4, "src": M4["src"]})

    # =========================================================================
    # 5. Lightning Dash Strike (qa_dash): mirrored Shield_Dash -> Sword_Dash
    # =========================================================================
    dur_d = 0.96
    MD = dict(
        src="Mirrored Shield_Dash + Sword_Dash",
        dur=dur_d, hit=0.30, cancel=0.48, again=0.58, hand="R",
    )
    c_shd = mj.Clip(os.path.join(LIB, "Shield_Dash.vrma"))
    c_swd = mj.Clip(os.path.join(LIB, "Sword_Dash.vrma"))
    warp_shd = mono([(0.00, 0.04), (0.28, 0.24)])
    warp_swd = mono([(0.12, 0.16), (0.30, 0.30), (0.48, 0.46), (0.72, 1.12), (0.96, 1.42)])

    def _pose_dash_raw(t):
        lift = 0.038 * bump(t, 0.34, 0.42, 0.56, 0.64)
        Ls, hs = c_shd.at(warp_shd(t))
        ps = mirror_pose(Pose(dict(Ls), np.array([0.0, max(0.64, IDLE_Y - (0.85 - float(hs[1])) * 0.50) + lift, 0.0])))
        Lw, hw = c_swd.at(warp_swd(t))
        pw = Pose(dict(Lw), np.array([0.0, max(0.64, IDLE_Y - (0.85 - float(hw[1])) * 0.50) + lift, 0.0]), {})
        if t < 0.12:
            p = ps
        elif t < 0.28:
            p = blend_raw(ps, pw, ease((t - 0.12) / 0.16))
        else:
            p = pw

        k = bump(t, 0.18, 0.29, 0.46, 0.64)
        p = lean(p, 8.0 * bump(t, 0.04, 0.14, 0.28, 0.44))
        p = aim_arm(p, "right", 0.30 * k, drop=0.02)
        p = palm(p, "right", 0.56 * k, angle=44.0)
        p = open_hands(p, 0.45 * k, 0.35 + 0.55 * k)
        if t > 0.18:
            p = look_ahead(p, most=32.0)
        p = blend_raw(IDLE_RAW, p, ease(t / 0.14))
        return blend_raw(p, IDLE_RAW, ease((t - 0.62) / (dur_d - 0.62)))

    t_d_land = 0.50
    _, _, td_yaw, td_tip = _measure_pose_feet(_pose_dash_raw(t_d_land))
    td_base = {"left": np.array([0.16, GROUND, 0.20]), "right": np.array([-0.20, GROUND, -0.26])}

    def pose_dash(t):
        p = _pose_dash_raw(t)
        if t <= 0.10:
            w_ik = 1.0 - ease(t / 0.10)
            stand_feet = {s: (IDLE_TOE[s].copy(), mc.foot_turned(s, IDLE_YAW[s]), None) for s in SIDES}
            p = ik_blend(p, stand_feet, w_ik)
        elif t >= t_d_land:
            w_ik = ease((t - t_d_land) / 0.14)
            feet = _step_to_idle_feet(td_base, td_yaw, td_tip, t, t_d_land, 0.64, dur_d - 0.02, step_lift=0.075)
            p = ik_blend(p, feet, w_ik)
        return p

    path_d = []
    for v in mc.leap_path(dur_d, 0.44, 3.4):
        path_d += [0.0, round(v, 4)]

    done("qa_dash", MD, pose_dash, dur=dur_d,
         is_air=lambda t: t < t_d_land + 0.14 or t > 0.64,
         extra={"at": at_of(pose_dash, MD["hit"], "R"), "path": path_d, "src": MD["src"]})

    # =========================================================================
    # 6. Power Ground Slide (qa_slide): Slide_Start -> Slide_Loop -> Slide_Exit
    # =========================================================================
    dur_sl = 1.18
    MS = dict(
        src="Slide_Start + Slide_Loop + Slide_Exit",
        dur=dur_sl, cancel=0.60, again=0.96,
        beats={"drop": 0.22, "rise": 0.80},
    )
    c_ss = mj.Clip(os.path.join(LIB, "Slide_Start.vrma"))
    c_sl = mj.Clip(os.path.join(LIB, "Slide_Loop.vrma"))
    c_se = mj.Clip(os.path.join(LIB, "Slide_Exit.vrma"))
    warp_ss = mono([(0.00, 0.04), (0.14, 0.16), (0.30, 0.32), (0.42, 0.50)])
    warp_sl = mono([(0.34, 0.00), (0.80, 0.60)])
    warp_se = mono([(0.74, 0.08), (0.96, 0.36), (1.18, 0.48)])

    def _slide_pose(clip, s, floor_lift=0.22):
        L, h = clip.at(s)
        hy = float(h[1])
        lift = floor_lift * max(0.0, min(1.0, (0.86 - hy) / 0.81))
        return Pose(dict(L), np.array([0.0, max(0.26, hy + lift), 0.0], dtype=float))

    def _pose_slide_raw(t):
        ps = _slide_pose(c_ss, warp_ss(t))
        pl = _slide_pose(c_sl, warp_sl(t))
        pe = _slide_pose(c_se, warp_se(t))
        if t < 0.34:
            p = ps
        elif t < 0.46:
            p = blend_raw(ps, pl, ease((t - 0.34) / 0.12))
        elif t < 0.72:
            p = pl
        elif t < 0.84:
            p = blend_raw(pl, pe, ease((t - 0.72) / 0.12))
        else:
            p = pe
        p = open_hands(p, 0.72, 0.52)
        p = look_ahead(p, most=26.0)
        p = blend_raw(IDLE_RAW, p, ease(t / 0.14))
        return blend_raw(p, IDLE_RAW, ease((t - 0.94) / (dur_sl - 0.94)))

    t_sl_exit = 0.96
    _, _, tsl_yaw, tsl_tip = _measure_pose_feet(_pose_slide_raw(t_sl_exit))
    tsl_base = {"left": np.array([0.14, GROUND, 0.18]), "right": np.array([-0.14, GROUND, -0.10])}

    def pose_slide(t):
        p = _pose_slide_raw(t)
        if t <= 0.10:
            w_ik = 1.0 - ease(t / 0.10)
            stand_feet = {s: (IDLE_TOE[s].copy(), mc.foot_turned(s, IDLE_YAW[s]), None) for s in SIDES}
            p = ik_blend(p, stand_feet, w_ik)
        elif t >= t_sl_exit - 0.04:
            w_ik = ease((t - (t_sl_exit - 0.04)) / 0.10)
            feet = _step_to_idle_feet(tsl_base, tsl_yaw, tsl_tip, t, t_sl_exit, 0.98, dur_sl - 0.02, step_lift=0.075)
            p = ik_blend(p, feet, w_ik)
        return p

    path_sl = []
    for v in mc.leap_path(dur_sl, 0.82, 3.3):
        path_sl += [0.0, round(v, 4)]

    done("qa_slide", MS, pose_slide, dur=dur_sl,
         is_air=lambda t: t < t_sl_exit + 0.06 or t > 0.98,
         extra={"path": path_sl, "src": MS["src"]})

    # =========================================================================
    # 7. Parkour Front Flip (qa_flip): Jog_Into_Flip + NinjaJump_Land
    # =========================================================================
    dur_fl = 1.08
    OFF_FL, APEX_FL, LAND_FL = 0.14, 0.40, 0.68
    MF = dict(
        src="Jog_Into_Flip + NinjaJump_Land",
        dur=dur_fl, again=0.88,
        beats={"takeoff": OFF_FL, "apex": APEX_FL, "land": LAND_FL},
    )
    warp_fl = mono([(0.00, 0.02), (0.14, 0.14), (0.40, 0.49), (0.68, 0.80), (0.88, 1.06)])
    warp_fl_land = mono([(0.52, 0.06), (0.68, 0.14), (0.82, 0.26), (1.08, 0.86)])

    def hips_y_flip(t):
        if t <= OFF_FL:
            u = ease(t / OFF_FL)
            return IDLE_Y * (1.0 - 0.14 * math.sin(math.pi * u))
        if t <= LAND_FL:
            u = (t - OFF_FL) / (LAND_FL - OFF_FL)
            peak = IDLE_Y + 1.24
            touch_y = 0.64
            base = IDLE_Y * (1.0 - u) + touch_y * u
            return base + (peak - IDLE_Y) * (4.0 * u * (1.0 - u)) ** 0.85
        u = (t - LAND_FL) / (dur_fl - LAND_FL)
        if u < 0.22:
            k = ease(u / 0.22)
            return 0.64 * (1.0 - k) + 0.56 * k
        k = ease((u - 0.22) / 0.78)
        return 0.56 * (1.0 - k) + IDLE_Y * k

    def _pose_flip_raw(t):
        hx, hz = hips_xz_arc(t, OFF_FL, LAND_FL, dur_fl)
        pf = flip_zero(warp_fl(t))
        pl_raw = land_clip.clip.at(warp_fl_land(t))
        pl = Pose(dict(pl_raw[0]), np.array([hx, hips_y_flip(t), hz]))
        if t < LAND_FL - 0.16:
            p = Pose(pf.L, np.array([hx, hips_y_flip(t), hz]), {})
        else:
            w_leg = ease((t - (LAND_FL - 0.16)) / 0.16)
            w_all = ease((t - LAND_FL) / 0.14)
            p_legs = blend_raw(pf, pl, w_leg)
            p = blend_upper(p_legs, blend_raw(pf, pl, w_all), 1.0)
        p = open_hands(p, 0.55, 0.55)
        if t > 0.56:
            p = look_ahead(p, most=30.0)
        p = blend_raw(IDLE_RAW, p, ease(t / 0.14))
        return blend_raw(p, IDLE_RAW, ease((t - 0.86) / (dur_fl - 0.86)))

    _, _, tfl_yaw, tfl_tip = _measure_pose_feet(_pose_flip_raw(LAND_FL))
    tfl_base = {"left": np.array([0.16, GROUND, 0.16]), "right": np.array([-0.18, GROUND, -0.24])}

    def pose_flip(t):
        p = _pose_flip_raw(t)
        if t <= OFF_FL * 0.6:
            w_ik = 1.0 - ease(t / (OFF_FL * 0.6))
            stand_feet = {s: (IDLE_TOE[s].copy(), mc.foot_turned(s, IDLE_YAW[s]), None) for s in SIDES}
            p = ik_blend(p, stand_feet, w_ik)
        elif t >= LAND_FL:
            w_ik = ease((t - LAND_FL) / 0.08)
            feet = _step_to_idle_feet(tfl_base, tfl_yaw, tfl_tip, t, LAND_FL, LAND_FL + 0.14, dur_fl - 0.02, step_lift=0.075)
            p = ik_blend(p, feet, w_ik)
        return p

    path_fl = []
    FAR_FL = 3.55
    for i in range(int(round(dur_fl * FPS)) + 1):
        t = i / FPS
        if t <= OFF_FL:
            z = 0.0
        elif t >= LAND_FL:
            z = FAR_FL
        else:
            u = (t - OFF_FL) / (LAND_FL - OFF_FL)
            z = FAR_FL * (1.0 - (1.0 - u) ** 1.25)
        path_fl += [0.0, round(z, 4)]

    done("qa_flip", MF, pose_flip, dur=dur_fl,
         is_air=lambda t: t < LAND_FL + 0.08 or t > LAND_FL + 0.14,
         extra={"path": path_fl, "src": MF["src"]})

    # =========================================================================
    # 8. Parkour Wall Kick (qa_wall): NinjaJump_Start -> Jump_OffWall_R -> NinjaJump_Land
    # =========================================================================
    dur_w = 1.18
    OFF_W, WALL_W, APEX_W, LAND_W = 0.10, 0.28, 0.50, 0.78
    MW = dict(
        src="NinjaJump_Start + Jump_OffWall_R + NinjaJump_Land",
        dur=dur_w, again=1.00,
        beats={"takeoff": OFF_W, "wall": WALL_W, "apex": APEX_W, "land": LAND_W},
    )
    c_nj = mj.Clip(os.path.join(LIB, "NinjaJump_Start.vrma"))
    c_wr = mj.Clip(os.path.join(LIB, "Jump_OffWall_R.vrma"))
    warp_wnj = mono([(0.00, 0.01), (0.26, 0.28)])
    warp_wwr = mono([(0.10, 0.04), (0.28, 0.18), (0.50, 0.36), (0.78, 0.68)])
    warp_wl = mono([(0.62, 0.06), (0.78, 0.14), (0.92, 0.24), (1.18, 0.90)])

    def hips_y_wall(t):
        if t <= OFF_W:
            return IDLE_Y * (1.0 - 0.12 * math.sin(math.pi * ease(t / OFF_W)))
        if t <= WALL_W:
            u = ease((t - OFF_W) / (WALL_W - OFF_W))
            return IDLE_Y + 0.50 * u
        if t <= LAND_W:
            u = (t - WALL_W) / (LAND_W - WALL_W)
            h0, peak, touch = IDLE_Y + 0.50, IDLE_Y + 1.28, 0.64
            base = h0 * (1.0 - u) + touch * u
            return base + (peak - 0.5 * (h0 + touch)) * (4.0 * u * (1.0 - u)) ** 0.82
        u = (t - LAND_W) / (dur_w - LAND_W)
        if u < 0.22:
            k = ease(u / 0.22)
            return 0.64 * (1.0 - k) + 0.56 * k
        k = ease((u - 0.22) / 0.78)
        return 0.56 * (1.0 - k) + IDLE_Y * k

    def path_wall_xz(t):
        if t <= OFF_W:
            return 0.0, 0.0
        if t <= WALL_W:
            u = ease((t - OFF_W) / (WALL_W - OFF_W))
            return -0.05 * u, 0.75 * u
        if t <= LAND_W:
            u = (t - WALL_W) / (LAND_W - WALL_W)
            x = -0.05 + 2.00 * (1.0 - (1.0 - u) ** 1.35)
            z = 0.75 + 2.00 * (1.0 - (1.0 - u) ** 1.30)
            return x, z
        return 1.95, 2.75

    def _pose_wall_raw(t):
        hx, hz = hips_xz_arc(t, OFF_W, LAND_W, dur_w)
        Ln, _ = c_nj.at(warp_wnj(t))
        pn = Pose(dict(Ln), np.array([hx, hips_y_wall(t), hz]))
        Lw, _ = c_wr.at(warp_wwr(t))
        pw = Pose(dict(Lw), np.array([hx, hips_y_wall(t), hz]))
        pl_raw = land_clip.clip.at(warp_wl(t))
        pl = Pose(dict(pl_raw[0]), np.array([hx, hips_y_wall(t), hz]))

        if t < 0.10:
            p = pn
        elif t < 0.26:
            p = blend_raw(pn, pw, ease((t - 0.10) / 0.16))
        elif t < LAND_W - 0.16:
            p = pw
        else:
            w_leg = ease((t - (LAND_W - 0.16)) / 0.16)
            w_all = ease((t - LAND_W) / 0.14)
            p_legs = blend_raw(pw, pl, w_leg)
            p = blend_upper(p_legs, blend_raw(pw, pl, w_all), 1.0)

        p = open_hands(p, 0.58, 0.58)
        p = look_ahead(p, most=32.0)
        p = blend_raw(IDLE_RAW, p, ease(t / 0.14))
        return blend_raw(p, IDLE_RAW, ease((t - 0.94) / (dur_w - 0.94)))

    _, _, tw_yaw, tw_tip = _measure_pose_feet(_pose_wall_raw(LAND_W))
    tw_base = {"left": np.array([0.16, GROUND, 0.16]), "right": np.array([-0.18, GROUND, -0.24])}

    def pose_wall(t):
        p = _pose_wall_raw(t)
        if t <= OFF_W * 0.6:
            w_ik = 1.0 - ease(t / (OFF_W * 0.6))
            stand_feet = {s: (IDLE_TOE[s].copy(), mc.foot_turned(s, IDLE_YAW[s]), None) for s in SIDES}
            p = ik_blend(p, stand_feet, w_ik)
        elif t >= LAND_W:
            w_ik = ease((t - LAND_W) / 0.08)
            feet = _step_to_idle_feet(tw_base, tw_yaw, tw_tip, t, LAND_W, LAND_W + 0.14, dur_w - 0.02, step_lift=0.075)
            p = ik_blend(p, feet, w_ik)
        return p

    path_w = []
    for i in range(int(round(dur_w * FPS)) + 1):
        wx, wz = path_wall_xz(i / FPS)
        path_w += [round(wx, 4), round(wz, 4)]

    pw_hit = pose_wall(WALL_W)
    _, P_wh = mj.fk(pw_hit.L, pw_hit.hips)
    wx_hit, wz_hit = path_wall_xz(WALL_W)
    wall_foot_x = min(float(P_wh["rightToes"][0]), float(P_wh["leftToes"][0])) / HH + wx_hit
    wall_foot_y = float(P_wh["rightToes"][1]) / HH
    wall_foot_z = float(P_wh["rightToes"][2]) / HH + wz_hit

    done("qa_wall", MW, pose_wall, dur=dur_w,
         is_air=lambda t: t < LAND_W + 0.08 or t > LAND_W + 0.14,
         extra={
             "path": path_w,
             "wallFoot": [round(wall_foot_x, 4), round(wall_foot_y, 4), round(wall_foot_z, 4)],
             "src": MW["src"],
         })

    notes.append("//   qa_1..qa_4   4-beat action-magic combo (Arc Slash -> Twin-Palm Counter -> 360° Gale -> Flip 2H Slam)")
    notes.append("//   qa_dash      explosive lightning dash strike (Mirrored Shield_Dash + Sword_Dash)")
    notes.append("//   qa_slide     power ground slide (Slide_Start + Slide_Loop + Slide_Exit)")
    notes.append("//   qa_flip      parkour front flip (Jog_Into_Flip + NinjaJump_Land)")
    notes.append("//   qa_wall      3D right-wall kick (NinjaJump_Start + Jump_OffWall_R + NinjaJump_Land)")
    return clips, marks, notes


def main():
    print(f"Building custom Quaternius CC0 action + parkour animations at {FPS} fps:")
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
    casts = {"fps": FPS, "clips": marks}
    head = (
        "// action-trial-anim.js: written by tools/make-action-trial-anim.py; do not edit by hand.\n"
        "// 8 custom AAA action-magic combo + parkour animations synthesized 100% from Quaternius UAL 1+2 (CC0)\n"
        "// in assets/animations/vrma/, posed on Vivi's proportions with two-bone IK and foot-planted paths.\n"
        "// Hips path in hips heights.\n"
        + "\n".join(notes) + "\n"
    )
    out = os.path.join(REPO, "action-trial-anim.js")
    with open(out, "w", encoding="utf-8") as fh:
        fh.write(
            head
            + "export const CHARACTER_ANIM = " + json.dumps(anim, separators=(",", ":")) + ";\n"
            + "export const ACTION_TRIAL_CASTS = " + json.dumps(casts, separators=(",", ":")) + ";\n"
        )
    print(f"wrote {out} ({os.path.getsize(out) // 1024} KB)")


if __name__ == "__main__":
    main()
