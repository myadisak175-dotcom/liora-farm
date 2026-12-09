#!/usr/bin/env python3
"""Make new Mixamo-based anime action-mage fire attack animations into fire-trial-anim.js
for standalone visual review on fire-anim.html (before wiring into vfx-gym.html).

Asked for on 8 Dec 2026: new fire attack animations built from the Mixamo library,
anime action-mage style (fluid spellcasting + fierce palm strikes + leaping flame slam),
leaving ☀️ ตะวันถล่ม untouched:

  ft_1          <- Standing_1H_Magic_Attack_01     Combo 1: sharp right-hand flame cast forward
  ft_2          <- Uppercut_Jab (s=1.45..2.05)     Combo 2: crisp left-hand rising palm strike (chains from ft_1)
  ft_3          <- Fireball                        Combo 3 (heavy): coiled Hadouken two-handed fire blast (chains from ft_2)
  ft_4          <- Mutant_Jump_Attack              Combo 4 (finisher): spring crouch, soaring arc, fierce 2H ground slam
  ft_v          <- Quad_Punch + Fireball           Volley 5 (รัว 5): 4 rapid L/R/L/R palm shots + 2H Hadouken finisher
  ft_charge_in  <- Standing_2H_Magic_Attack_03     Charge entry: raises hands into sustained 2H spell stance
  ft_charge     <- Standing_2H_Magic_Attack_03     Charge loop: breathing sustained 2H aim (seamless loop)
  ft_release    <- Standing_2H_Magic_Attack_02     Charge release (🎯 ไฟตามเป้า): explosive 2H blast forward
  ft_mael       <- Standing_1H_Cast_Spell_01       Swipe up (🌀 วังวนเพลิง): dips low & hurls flame orb skyward

Usage (from repo root; needs numpy + Mixamo VRMA files in assets/animations/mixamo/ which is gitignored):
  node tools/mixamo-to-vrma.mjs assets/animations/mixamo assets/animations/mixamo/*.fbx
  python3 tools/make-fire-trial-anim.py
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

KIT = dict(
    quick=0.22,
    volley=[0.18 + 0.19 * i for i in range(5)],
    charge_hit=0.18,
    mael_hit=0.30,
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
    clip = {"times": [i / FPS for i in range(len(frames))], "rot": {b: [tuple(q) for q in v] for b, v in rot.items()},
            "hips": hips, "rest_hips": [0.0, HH, 0.0]}
    tracks, hips_flat, n = bake_mod.bake(clip)
    return {"duration": round((len(frames) - 1) / FPS, 4), "frames": n, "loop": loop, "speed": 0.0,
            "tracks": tracks, "hips": hips_flat}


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
        self.base = {s: np.array([base[s][0], GROUND, base[s][1]]) if base else IDLE_TOE[s].copy()
                     for s in SIDES}
        self.centre = np.mean([self.base[s] for s in SIDES], axis=0)
        # Default stance ceiling: if base is wider than IDLE_TOE, drop max hips Y slightly so IK never over-stretches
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
    """Measure max bone delta/frame (deg), max foot slide/frame when grounded (mm), and NaN guard."""
    max_deg = 0.0
    max_bone = ""
    max_slide = 0.0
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
        air = is_air(i / FPS) if is_air else False
        if prev_toes is not None and not air and not (is_air and is_air((i - 1) / FPS)):
            for s in SIDES:
                if toes[s][1] < GROUND + 0.05 and prev_toes[s][1] < GROUND + 0.05:
                    sl = float(np.linalg.norm((toes[s] - prev_toes[s])[[0, 2]]))
                    if sl > max_slide:
                        max_slide = sl
        prev_L = L
        prev_toes = toes
    return max_deg, max_bone, max_slide * 1000.0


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
        max_deg, max_bone, max_slide = check_clip(name, frames, is_air=is_air)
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
        print(f"  {name:<14} {dur:.2f}s ({len(frames):3d}f) | hips {low:.3f}..{high:.3f} | "
              f"short={settle.short*1000:4.1f}mm slide={max_slide:4.1f}mm | maxStep={max_deg:4.1f}° ({max_bone})")
        return frames

    # =========================================================================
    # 1. Combo Beat 1 (ft_1): Standing_1H_Magic_Attack_01
    # Coils right shoulder back, whips hips & chest open, thrusts right flame palm forward
    # =========================================================================
    M1 = dict(
        src="Standing_1H_Magic_Attack_01",
        warp=[(0.00, 0.38), (0.09, 0.56), (0.24, 1.00), (0.36, 1.24), (0.60, 1.66), (0.86, 2.10)],
        enter=0.12, leave=(0.50, 0.86), hit=0.24, cancel=0.36, hand="R",
    )
    s1 = GroundedClip(M1["src"], ref=0.0, depth=0.72, sway=0.50, turn_offset=6.0)

    def pose1(s, t):
        p = s1.at(s)
        k = bump(t, 0.11, 0.23, 0.36, 0.58)
        p = aim_arm(p, "right", 0.24 * k, drop=0.02)
        p = palm(p, "right", 0.62 * k, angle=46.0)
        p = open_hands(p, 0.45 * bump(t, 0.04, 0.16, 0.42, 0.65), 0.25 + 0.65 * k)
        return look_ahead(p, most=32.0)

    p1 = wrap_move(M1, pose1, before=IDLE)
    done("ft_1", M1, p1, extra={"at": at_of(p1, M1["hit"], "R"), "src": M1["src"]})
    cut1 = p1(M1["cancel"])

    # =========================================================================
    # 2. Combo Beat 2 (ft_2): Uppercut_Jab (left-hand rising flame palm strike)
    # Flows right out of ft_1's right-extended follow-through -> whips left palm up & forward!
    # =========================================================================
    M2 = dict(
        src="Uppercut_Jab",
        warp=[(0.00, 1.48), (0.10, 1.60), (0.22, 1.79), (0.34, 1.88), (0.62, 2.95), (0.86, 3.45)],
        enter=0.14, leave=(0.48, 0.86), hit=0.22, cancel=0.35, hand="L",
    )
    s2 = GroundedClip(M2["src"], ref=0.0, depth=0.70, sway=0.50, turn_offset=16.0)

    def pose2(s, t):
        p = s2.at(s)
        k = bump(t, 0.09, 0.21, 0.35, 0.56)
        p = aim_arm(p, "left", 0.26 * k, drop=-0.08)
        p = palm(p, "left", 0.58 * k, angle=44.0)
        p = open_hands(p, 0.25 + 0.65 * k, 0.40 * bump(t, 0.05, 0.18, 0.42, 0.65))
        return look_ahead(p, most=32.0)

    p2 = wrap_move(M2, pose2, before=cut1)
    done("ft_2", M2, p2, extra={"at": at_of(p2, M2["hit"], "L"), "src": M2["src"]})
    cut2 = p2(M2["cancel"])

    # =========================================================================
    # 3. Combo Beat 3 (ft_3): Fireball (Street Fighter Hadouken!)
    # Coils both palms back at right hip, steps into wide stance & blasts both palms ahead!
    # =========================================================================
    M3 = dict(
        src="Fireball",
        warp=[(0.00, 1.08), (0.16, 1.48), (0.35, 2.22), (0.49, 2.52), (0.76, 2.95), (1.06, 3.30)],
        enter=0.16, leave=(0.64, 1.06), hit=0.35, cancel=0.50, fx=0.12, hand="B",
    )
    fb_stance = {"left": (0.14, 0.20), "right": (-0.18, -0.24)}
    s3 = GroundedClip(M3["src"], ref=0.0, depth=0.80, sway=0.55, base=fb_stance, turn_offset=28.0, max_hips_y=0.79)

    def pose3(s, t):
        p = s3.at(s)
        k = bump(t, 0.20, 0.34, 0.50, 0.72)
        p = aim_arm(p, "left", 0.32 * k, drop=0.02)
        p = aim_arm(p, "right", 0.32 * k, drop=0.02)
        p = palm(p, "left", 0.62 * k, angle=46.0)
        p = palm(p, "right", 0.62 * k, angle=46.0)
        p = open_hands(p, 0.35 + 0.55 * k, 0.35 + 0.55 * k)
        return look_ahead(p, most=38.0)

    p3 = wrap_move(M3, pose3, before=cut2)
    done("ft_3", M3, p3, extra={"at": at_of(p3, M3["hit"], "B"), "src": M3["src"]})
    cut3 = p3(M3["cancel"])

    # =========================================================================
    # 4. Combo Beat 4 (ft_4): Mutant_Jump_Attack (soaring fire slam finisher!)
    # Crouch -> spring high into arc -> dual overhead windup -> slam down onto ground -> rise
    # =========================================================================
    M4 = dict(
        src="Mutant_Jump_Attack",
        warp=[(0.00, 0.14), (0.22, 0.48), (0.58, 1.02), (0.92, 1.62), (0.98, 1.72), (1.24, 2.25), (1.76, 3.55)],
        enter=0.14, leave=(1.38, 1.82), hit=0.95, again=1.28, hand="B",
    )
    mja_clip = mj.Clip(os.path.join(mj.MOCAP, f"{M4['src']}.vrma"))
    warp4 = mono(M4["warp"])
    m4_c0 = float(mja_clip.at(0.0)[1][1])
    OFF4, LAND4 = 0.22, 0.92
    FAR4 = 1.28
    dur4 = M4["leave"][1]

    def path4_m(t):
        if t <= OFF4:
            return 0.0
        if t >= LAND4:
            return FAR4
        u = (t - OFF4) / (LAND4 - OFF4)
        return FAR4 * (1.0 - (1.0 - u) ** 1.4)

    # Measure clip's exact touchdown pose so legs/feet hand off smoothly into planted landing IK
    L_t4, h_t4 = mja_clip.at(warp4(LAND4))
    h_t4 = np.array(h_t4, dtype=float)
    hy_t4 = IDLE_Y + (float(h_t4[1]) - m4_c0) * 0.80
    h_t4_norm = np.array([float(h_t4[0]) * 0.35, hy_t4, 0.0])
    R_t4, P_t4 = mj.fk(L_t4, h_t4_norm)
    touch_toes = {side: P_t4[f"{side}Toes"].copy() for side in SIDES}
    touch_yaw = {side: mc.yaw_of(P_t4[f"{side}Toes"] - P_t4[f"{side}Foot"]) for side in SIDES}
    touch_tip = {side: max(0.0, mj.pitch_of(R_t4[f"{side}Foot"], side)) for side in SIDES}
    land_base = {side: np.array([touch_toes[side][0], GROUND, touch_toes[side][2]]) for side in SIDES}
    idle_foot_r = {side: mc.foot_turned(side, IDLE_YAW[side]) for side in SIDES}

    def pose4(s, t):
        L, h = mja_clip.at(s)
        h = np.array(h, dtype=float)
        h_x = float(h[0]) * 0.35
        if s < 0.48:
            hy = IDLE_Y - (m4_c0 - float(h[1])) * 0.72
        elif s <= 1.62:
            hy = IDLE_Y + (float(h[1]) - m4_c0) * 0.80
        else:
            u_rise = ease((t - (LAND4 + 0.24)) / (dur4 - (LAND4 + 0.24)))
            cap = 0.79 * (1.0 - u_rise) + IDLE_Y * u_rise
            hy = min(cap, max(0.49, IDLE_Y - (m4_c0 - float(h[1])) * 0.88))
        hips = np.array([h_x, hy, 0.0])

        if t <= OFF4:
            feet = {side: (IDLE_TOE[side].copy(), idle_foot_r[side], None) for side in SIDES}
            p = Pose(dict(L), hips, feet)
            p = blend(cut3, p, ease(t / M4["enter"]))
        elif t < LAND4:
            p = Pose(dict(L), hips, {})
            k_slam = bump(t, 0.68, 0.90, 1.05, 1.25)
            p = palm(p, "left", 0.55 * k_slam, angle=38.0)
            p = palm(p, "right", 0.55 * k_slam, angle=38.0)
        else:
            u_down = ease((t - LAND4) / 0.08)
            u_rise = ease((t - (LAND4 + 0.28)) / (dur4 - (LAND4 + 0.28)))
            feet = {}
            for side in SIDES:
                start_toe = np.array([touch_toes[side][0], max(GROUND, touch_toes[side][1]), touch_toes[side][2]])
                planted_toe = start_toe * (1.0 - u_down) + land_base[side] * u_down
                toe = planted_toe * (1.0 - u_rise) + IDLE_TOE[side] * u_rise
                if 0.0 < u_rise < 1.0:
                    toe[1] += min(0.06, 0.30 * float(np.linalg.norm(IDLE_TOE[side] - land_base[side]))) * math.sin(math.pi * u_rise)
                yaw = touch_yaw[side] * (1.0 - u_rise) + IDLE_YAW[side] * u_rise
                tip = touch_tip[side] * (1.0 - u_down)
                feet[side] = (toe, mc.foot_turned(side, yaw, tip), None)
            p = Pose(dict(L), hips, feet)
            k_hold = 1.0 - ease((t - (LAND4 + 0.24)) / 0.22)
            p = palm(p, "left", 0.50 * k_hold, angle=36.0)
            p = palm(p, "right", 0.50 * k_hold, angle=36.0)
        p = open_hands(p, 0.78, 0.78)
        p = look_ahead(p, most=36.0)
        if M4["leave"]:
            p = blend(p, IDLE, ease((t - M4["leave"][0]) / (M4["leave"][1] - M4["leave"][0])))
        return p

    path4 = []
    for i in range(int(round(dur4 * FPS)) + 1):
        path4 += [0.0, round(path4_m(i / FPS) / HH, 4)]

    done("ft_4", M4, lambda t: pose4(warp4(t), t), dur=dur4,
         is_air=lambda t: (OFF4 - 0.02 < t < LAND4 + 0.08) or t > LAND4 + 0.26,
         extra={
             "at": at_of(lambda tt: pose4(warp4(tt), tt), M4["hit"], "B"),
             "path": path4,
             "beats": {"takeoff": OFF4, "apex": 0.58, "slam": M4["hit"], "land": LAND4},
             "src": M4["src"],
         })

    # =========================================================================
    # 5. Volley 5 (ft_v, รัว 5): Quad_Punch (4 rapid L/R/L/R strikes) + Fireball 2H finisher
    # =========================================================================
    V_SHOTS = KIT["volley"]
    MV = dict(
        src="Quad_Punch",
        warp=[(0.00, 0.26), (0.18, 0.50), (0.37, 0.70), (0.56, 0.92), (0.75, 1.18), (0.94, 1.38), (1.20, 1.65)],
        hit=[round(x, 3) for x in V_SHOTS],
        again=1.22, leave=(1.12, 1.54), hand="LR",
    )
    v_stance = {"left": (0.20, 0.16), "right": (-0.24, -0.22)}
    sv_q = GroundedClip("Quad_Punch", ref=0.0, depth=0.65, sway=0.45, base=v_stance, turn_offset=16.0, max_hips_y=0.79)
    sv_f = GroundedClip("Fireball", ref=0.0, depth=0.75, sway=0.50, base=v_stance, turn_offset=28.0, max_hips_y=0.79)
    warp_vq = mono(MV["warp"])
    warp_vf = mono([(0.70, 1.58), (0.94, 2.24), (1.14, 2.55), (1.54, 3.15)])

    def pose_v(t):
        pq = sv_q.at(warp_vq(t))
        if t > 0.70:
            pf = sv_f.at(warp_vf(t))
            p = blend(pq, pf, ease((t - 0.70) / 0.18))
        else:
            p = pq
        eL = max(bump(t, V_SHOTS[0] - 0.10, V_SHOTS[0], V_SHOTS[0] + 0.04, V_SHOTS[0] + 0.14),
                 bump(t, V_SHOTS[2] - 0.10, V_SHOTS[2], V_SHOTS[2] + 0.04, V_SHOTS[2] + 0.14),
                 bump(t, V_SHOTS[4] - 0.12, V_SHOTS[4], V_SHOTS[4] + 0.08, V_SHOTS[4] + 0.24))
        eR = max(bump(t, V_SHOTS[1] - 0.10, V_SHOTS[1], V_SHOTS[1] + 0.04, V_SHOTS[1] + 0.14),
                 bump(t, V_SHOTS[3] - 0.10, V_SHOTS[3], V_SHOTS[3] + 0.04, V_SHOTS[3] + 0.14),
                 bump(t, V_SHOTS[4] - 0.12, V_SHOTS[4], V_SHOTS[4] + 0.08, V_SHOTS[4] + 0.24))
        p = aim_arm(p, "left", 0.35 * eL, drop=0.02)
        p = aim_arm(p, "right", 0.35 * eR, drop=0.02)
        p = palm(p, "left", 0.62 * eL, angle=48.0)
        p = palm(p, "right", 0.62 * eR, angle=48.0)
        p = open_hands(p, 0.35 + 0.60 * eL, 0.35 + 0.60 * eR)
        p = look_ahead(p, most=32.0)
        p = blend(IDLE, p, ease(t / 0.12))
        return blend(p, IDLE, ease((t - MV["leave"][0]) / (MV["leave"][1] - MV["leave"][0])))

    v_hands = ("left", "right", "left", "right", "both")
    v_ats = [at_of(pose_v, c, "B" if who == "both" else who[0].upper()) for c, who in zip(V_SHOTS, v_hands)]
    done("ft_v", MV, pose_v,
         is_air=lambda t: t < 0.12 or t > MV["leave"][0],
         extra={"at": v_ats, "hands": ["L", "R", "L", "R", "B"], "src": "Quad_Punch + Fireball"})

    # =========================================================================
    # 6. Held Charge Entry (ft_charge_in) + Loop (ft_charge) + Release (ft_release)
    # Standing_2H_Magic_Attack_03 sustained dual-palm circle hold -> Attack_02 forward blast!
    # =========================================================================
    c_stance = {"left": (0.14, 0.20), "right": (-0.18, -0.24)}
    sc = GroundedClip("Standing_2H_Magic_Attack_03", ref=0.0, depth=0.80, sway=0.45, base=c_stance, max_hips_y=0.785)

    dur_cl = 1.60
    warp_cl = mono([(0.0, 1.35), (0.8, 2.25), (1.6, 3.10)])

    def _charge_raw(t):
        p = sc.at(warp_cl(t))
        p = aim_arm(p, "left", 0.22, drop=0.02)
        p = aim_arm(p, "right", 0.22, drop=0.02)
        p = palm(p, "left", 0.38, angle=38.0)
        p = palm(p, "right", 0.38, angle=38.0)
        p.hips[1] = min(0.785, p.hips[1] - 0.010 + 0.009 * math.sin(2.0 * math.pi * t / dur_cl))
        return look_ahead(open_hands(p, 0.78, 0.78), most=25.0)

    def pose_charge(t):
        p = _charge_raw(t)
        if t > dur_cl - 0.32:
            w = ease((t - (dur_cl - 0.32)) / 0.32)
            p = blend(p, _charge_raw(0.0), w)
        return p

    charge_p0 = pose_charge(0.0)

    MCI = dict(src="Standing_2H_Magic_Attack_03", warp=[(0.0, 0.42), (0.18, 0.85), (0.42, 1.35)],
               enter=0.14, dur=0.42)
    warp_ci = mono(MCI["warp"])

    def pose_ci(t):
        p = sc.at(warp_ci(t))
        u = ease(t / 0.42)
        p = aim_arm(p, "left", 0.22 * u, drop=0.02)
        p = aim_arm(p, "right", 0.22 * u, drop=0.02)
        p = palm(p, "left", 0.38 * u, angle=38.0)
        p = palm(p, "right", 0.38 * u, angle=38.0)
        p = open_hands(look_ahead(p, most=30.0), 0.72, 0.72)
        p = blend(IDLE, p, ease(t / MCI["enter"]))
        return blend(p, charge_p0, ease((t - 0.28) / 0.14))

    done("ft_charge_in", MCI, pose_ci, dur=MCI["dur"], is_air=lambda t: t < 0.14, extra={"src": MCI["src"]})
    done("ft_charge", {"dur": dur_cl}, pose_charge, dur=dur_cl, loop=True, extra={"src": MCI["src"]})

    # Release (🎯 ไฟตามเป้า): blends smoothly out of charge_p0 into Attack_02 forward blast
    MCR = dict(
        src="Standing_2H_Magic_Attack_02",
        warp=[(0.00, 1.18), (0.18, 1.50), (0.34, 1.74), (0.60, 2.15), (0.88, 2.55)],
        enter=0.14, leave=(0.52, 0.88), hit=0.18, again=0.48, hand="B",
    )
    sr = GroundedClip(MCR["src"], ref=0.0, depth=0.75, sway=0.50, base=c_stance, max_hips_y=0.785)

    def pose_cr(s, t):
        p = sr.at(s)
        k = bump(t, 0.05, 0.18, 0.36, 0.58)
        p = aim_arm(p, "left", 0.30 * k, drop=0.02)
        p = aim_arm(p, "right", 0.30 * k, drop=0.02)
        p = palm(p, "left", 0.65 * k, angle=48.0)
        p = palm(p, "right", 0.65 * k, angle=48.0)
        p = open_hands(p, 0.55 + 0.40 * k, 0.55 + 0.40 * k)
        return look_ahead(p, most=32.0)

    pr = wrap_move(MCR, pose_cr, before=charge_p0)
    done("ft_release", MCR, pr, is_air=lambda t: t > MCR["leave"][0],
         extra={"at": at_of(pr, MCR["hit"], "B"), "src": MCR["src"]})

    # =========================================================================
    # 7. Swipe-Up Maelstrom (ft_mael, 🌀 วังวนเพลิง): Standing_1H_Cast_Spell_01
    # Dips low gathering flame -> thrusts right arm skyward at t=0.30s -> commands sky -> settles
    # =========================================================================
    MM = dict(
        src="Standing_1H_Cast_Spell_01",
        warp=[(0.00, 0.25), (0.14, 0.42), (0.30, 0.76), (0.54, 1.08), (0.84, 1.55), (1.10, 2.05)],
        enter=0.12, leave=(0.70, 1.10), hit=0.30, again=0.68, hand="R",
    )
    sm = GroundedClip(MM["src"], ref=0.0, depth=0.72, sway=0.50, turn_offset=22.0)

    def pose_m(s, t):
        p = sm.at(s)
        k = bump(t, 0.14, 0.29, 0.52, 0.78)
        p = palm(p, "right", 0.45 * k, angle=32.0)
        p = open_hands(p, 0.55 * k, 0.45 + 0.50 * k)
        return look_ahead(p, most=36.0)

    pm = wrap_move(MM, pose_m, before=IDLE)
    done("ft_mael", MM, pm, extra={"at": at_of(pm, MM["hit"], "R"), "src": MM["src"]})

    notes.append("//   ft_1..ft_4   4-beat fire combo (1H R cast -> 1H L uppercut -> 2H Hadouken -> leaping ground slam)")
    notes.append("//   ft_v         5-shot rapid flame palm barrage + 2H Hadouken finisher")
    notes.append("//   ft_charge_*  sustained 2H spell hold & explosive 2H seeker release")
    notes.append("//   ft_mael      skyward flame hurl for maelstrom")
    return clips, marks, notes


def main():
    print(f"Building Mixamo fire trial animations at {FPS} fps:")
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
        "// fire-trial-anim.js: written by tools/make-fire-trial-anim.py; do not edit by hand.\n"
        "// New Mixamo-based anime action-mage fire attack animations for trial on fire-anim.html (Adobe Mixamo:\n"
        "// free to use in this game, not CC0), posed again for Vivi's proportions and timed for fire skills.\n"
        "// Hips path in hips heights.\n"
        + "\n".join(notes) + "\n"
    )
    out = os.path.join(REPO, "fire-trial-anim.js")
    with open(out, "w", encoding="utf-8") as fh:
        fh.write(
            head
            + "export const CHARACTER_ANIM = " + json.dumps(anim, separators=(",", ":")) + ";\n"
            + "export const FIRE_TRIAL_CASTS = " + json.dumps(casts, separators=(",", ":")) + ";\n"
        )
    print(f"wrote {out} ({os.path.getsize(out) // 1024} KB)")


if __name__ == "__main__":
    main()
