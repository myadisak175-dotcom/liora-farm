#!/usr/bin/env python3
"""Synthesize 8 custom 60 fps Souls-like Incantation animations (Souls-Anime
pacing) exclusively from Quaternius Universal Animation Library 1+2 (100% CC0,
assets/animations/vrma/) + 2-bone arm/leg IK pose sculpting into souls-magic-anim.js
for standalone visual review on souls-magic.html.

Leaves Mixamo, index.html, vfx-gym.html, fire-anim.html, action-anim.html, and
existing animation files completely untouched:

  si_q1        <- Sword_Regular_A lunge + right open-palm arc sweep (Catch Flame · Combo 1/3)
  si_q2        <- Sword_Regular_B + Punch_Cross + Spell_Simple_Shoot (Bestial Sling · Combo 2/3)
  si_spear     <- OverhandThrow + high still-point draw & hurl (Lightning Spear · Combo 3/3)
  si_prayer    <- Idle_Loop + reverent bow clasp -> radiant Golden Vow open (Sacred Prayer)
  si_charge_in <- IDLE -> wide low power stance, twin hands cupping seal orb
  si_charge    <- Seamless periodic 1.20s breathing & seal-compression loop
  si_release   <- Deep inward compression -> twin-palm Wrath of Gold blast & recoil
  si_plunge    <- NinjaJump_Start + overhead stake hang + NinjaJump_Land slam (Fortissax Dive)

Usage (from repo root; needs numpy; only uses CC0 files in assets/animations/vrma):
  python3 tools/make-souls-magic-anim.py
"""
import importlib.util
import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from vrma_pose import LIB, REPO, frame, quat_of, rx, ry, rz, slerp_m, two_bone, unit  # noqa: E402


def _tool(name, file):
    spec = importlib.util.spec_from_file_location(name, os.path.join(HERE, file))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


at = _tool("action_trial", "make-action-trial-anim.py")
fc = at.fc
mc, mj = at.mc, at.mj
sk, HH, FPS = at.sk, at.HH, at.FPS
SIDES = at.SIDES
Pose, blend, blend_raw, blend_upper = at.Pose, at.blend, at.blend_raw, at.blend_upper
ik_blend, settle = at.ik_blend, at.settle
GroundedLibClip = at.GroundedLibClip
ease, bump, mono = at.ease, at.bump, at.mono
look_ahead = at.look_ahead
IDLE, IDLE_RAW, IDLE_Y, IDLE_TOE, IDLE_YAW, GROUND = (
    at.IDLE, at.IDLE_RAW, at.IDLE_Y, at.IDLE_TOE, at.IDLE_YAW, at.GROUND
)
mirror_pose, mirror_bone_name = at.mirror_pose, at.mirror_bone_name
baked, check_clip = at.baked, at.check_clip


def clamp01(u):
    return min(1.0, max(0.0, float(u)))


def lerp_v(a, b, u):
    u = clamp01(u)
    return (1.0 - u) * np.array(a, dtype=float) + u * np.array(b, dtype=float)


def slerp_vec(a, b, u):
    """Smooth spherical arc between 3D direction vectors so poles/targets sweep around the body."""
    u = clamp01(u)
    va, vb = np.array(a, dtype=float), np.array(b, dtype=float)
    na, nb = np.linalg.norm(va), np.linalg.norm(vb)
    if na < 1e-6 or nb < 1e-6:
        return lerp_v(va, vb, u)
    ua, ub = va / na, vb / nb
    dot = max(-1.0, min(1.0, float(np.dot(ua, ub))))
    if dot > 0.9995:
        d = unit(ua * (1.0 - u) + ub * u)
    elif dot < -0.995:
        perp = np.array([0.0, 1.0, 0.0]) if abs(ua[1]) < 0.8 else np.array([1.0, 0.0, 0.0])
        ortho = unit(np.cross(ua, perp))
        ang = math.pi * u
        d = unit(ua * math.cos(ang) + ortho * math.sin(ang))
    else:
        th = math.acos(dot)
        d = (math.sin((1.0 - u) * th) * ua + math.sin(u * th) * ub) / math.sin(th)
    return d * (na * (1.0 - u) + nb * u)


def hand_mat(side, fingers_dir, back_dir):
    """Build valid SO(3) hand orientation matrix from (fingers_dir, back_of_hand_dir)."""
    s = 1.0 if side == "left" else -1.0
    f = unit(np.array(fingers_dir, dtype=float))
    bk = np.array(back_dir, dtype=float)
    bk = bk - f * np.dot(bk, f)
    if np.linalg.norm(bk) < 1e-4:
        alt = np.array([0.0, 1.0, 0.0]) if abs(f[1]) < 0.85 else np.array([0.0, 0.0, 1.0])
        bk = alt - f * np.dot(alt, f)
    return frame(s * f, unit(bk))


def hips_xz_arc(t, off, land, dur):
    if t <= off + 0.08:
        w = 1.0 - ease((t - off * 0.6) / (off * 0.6 + 0.08))
    elif t >= land:
        w = ease((t - (land + 0.14)) / max(0.05, dur - (land + 0.14)))
    else:
        w = 0.0
    return float(IDLE.hips[0]) * w, float(IDLE.hips[2]) * w


# Preload anatomical sword-grip fingers from Quaternius Sword_Idle (for spears/stakes)
_sw_idle_L, _ = mj.Clip(os.path.join(LIB, "Sword_Idle.vrma")).at(0.0)
GRIP_RIGHT = {b: _sw_idle_L[b].copy() for b in mc.FINGERS if b.startswith("right")}
_MIRROR_S = np.diag([-1.0, 1.0, 1.0])
GRIP_LEFT = {
    b: (_MIRROR_S @ _sw_idle_L[mirror_bone_name(b)] @ _MIRROR_S)
    for b in mc.FINGERS if b.startswith("left")
}


def set_fingers(p, side, mode="flat", w=1.0):
    """Style a hand's fingers smoothly: flat | soft | claw | grip."""
    w = clamp01(w)
    if w <= 1e-4:
        return p
    L = dict(p.L)
    grip_map = GRIP_LEFT if side == "left" else GRIP_RIGHT
    for b in mc.FINGERS:
        if not b.startswith(side):
            continue
        rest = sk.first.get(b, np.eye(3))
        if mode == "flat":
            tgt = np.eye(3)
        elif mode == "soft":
            tgt = slerp_m(np.eye(3), rest, 0.25 if "Thumb" in b else 0.18)
        elif mode == "claw":
            tgt = slerp_m(np.eye(3), grip_map[b], 0.52)
        elif mode == "grip":
            tgt = grip_map[b]
        else:
            tgt = rest
        L[b] = slerp_m(L[b], tgt, w)
    return Pose(L, p.hips, p.feet)


def add_torso_rot(p, spine=(0, 0, 0), chest=(0, 0, 0), upper=(0, 0, 0), neck=(0, 0, 0), head=(0, 0, 0), w=1.0):
    """Apply incremental Euler rotations (pitchX, yawY, rollZ in degrees) along torso/neck/head."""
    w = clamp01(w)
    if w <= 1e-4:
        return p
    L = dict(p.L)
    specs = (("spine", spine), ("chest", chest), ("upperChest", upper), ("neck", neck), ("head", head))
    for b, (ax, ay, az) in specs:
        if abs(ax) + abs(ay) + abs(az) < 1e-4:
            continue
        rot = ry(math.radians(ay)) @ rx(math.radians(ax)) @ rz(math.radians(az))
        L[b] = slerp_m(L[b], L[b] @ rot, w)
    return Pose(L, p.hips, p.feet)


def place_arm_ik(p, side, target_fn, pole_dir, hand_rot=None, w=1.0, shoulder_euler=None):
    """Solve 2-bone arm IK onto `target_fn(R, P)` with `hand_rot` SO(3) matrix (avoids vector degeneracies)."""
    w = clamp01(w)
    if w <= 1e-4:
        return p
    s = 1.0 if side == "left" else -1.0
    sh = f"{side}Shoulder"
    up = f"{side}UpperArm"
    lo = f"{side}LowerArm"
    hd = f"{side}Hand"
    L = dict(p.L)
    if shoulder_euler is not None:
        sx, sy, sz = shoulder_euler
        s_rot = ry(math.radians(sy)) @ rx(math.radians(sx)) @ rz(math.radians(sz))
        L[sh] = slerp_m(L[sh], s_rot, w)
    R, P = mj.fk(L, p.hips)
    S = P[up]
    target = np.array(target_fn(R, P), dtype=float)
    a, b = sk.length(lo), sk.length(hd)
    d_vec = target - S
    d = float(np.linalg.norm(d_vec))
    if d < 1e-5:
        return p
    W = S + unit(d_vec) * min(max(d, abs(a - b) + 0.015), (a + b) * 0.96)
    pole = unit(np.array(pole_dir, dtype=float))
    E, axis = two_bone(S, W, a, b, pole)
    hinge = np.array([0.0, -s, 0.0])
    D_up = frame(unit(E - S), axis) @ frame(unit(sk.offset[lo]), hinge).T
    D_lo = frame(unit(W - E), axis) @ frame(unit(sk.offset[hd]), hinge).T
    D_hd = hand_rot if hand_rot is not None else D_lo
    L[up] = slerp_m(L[up], R[sh].T @ D_up, w)
    L[lo] = slerp_m(L[lo], D_up.T @ D_lo, w)
    L[hd] = slerp_m(L[hd], D_lo.T @ D_hd, w)
    return Pose(L, p.hips, p.feet)


def rel_chest(P, dx, dy, dz):
    """Upper-chest-local anchor in hero world coordinates (+X left, +Y up, +Z forward)."""
    return P["upperChest"] + np.array([dx, dy, dz], dtype=float)


def stand_pose_base(hips_dy=0.0, z_shift=0.0, step_left_u=0.0, step_left_lift=0.0, tip_l_deg=0.0, tip_r_deg=0.0):
    """Standing Pose from IDLE: right foot firmly anchored, optional lifted step on left foot + heel tip."""
    L = dict(IDLE.L)
    hips = IDLE.hips.copy() + np.array([0.04 * step_left_u, hips_dy, z_shift], dtype=float)
    left_target = IDLE_TOE["left"].copy() + np.array([0.11, 0.0, 0.05])
    left_toe = lerp_v(IDLE_TOE["left"], left_target, step_left_u)
    left_toe[1] += step_left_lift * math.sin(math.pi * clamp01(step_left_u))
    left_yaw = IDLE_YAW["left"] + 6.0 * step_left_u
    feet = {
        "left": (left_toe, mc.foot_turned("left", left_yaw, math.radians(tip_l_deg)), None),
        "right": (IDLE_TOE["right"].copy(), mc.foot_turned("right", IDLE_YAW["right"], math.radians(tip_r_deg)), None),
    }
    return Pose(L, hips, feet)


def calm_upper_base(p, weight=0.65):
    """Blend p's upper-body/spine halfway toward calm IDLE spine so arm IK solves on steady shoulders."""
    L = dict(p.L)
    for b in ("hips", "spine", "chest", "upperChest", "neck", "head", "leftShoulder", "rightShoulder"):
        L[b] = slerp_m(L[b], IDLE.L[b], weight)
    return Pose(L, p.hips, p.feet)


def palm_at_world(p, side):
    _, P = mj.fk(p.L, p.hips)
    return P[f"{side}Hand"] + np.array([0.0, 0.0, 0.04])


def build():
    clips, marks, notes = {}, {}, []

    def at_of(pose, t, side):
        if side == "B":
            p = pose(t)
            q = 0.5 * (palm_at_world(p, "left") + palm_at_world(p, "right"))
        else:
            q = palm_at_world(pose(t), {"L": "left", "R": "right"}[side])
        return [round(float(v) / HH, 4) for v in q]

    def done(name, m, pose, dur=None, loop=False, extra=None, is_air=None):
        settle.short = 0.0
        dur = dur or m.get("dur")
        frames = [settle(pose(i / FPS)) for i in range(int(round(dur * FPS)) + 1)]
        if loop:
            frames[-1] = frames[0]
        st = check_clip(name, frames, is_air=is_air)
        clips[name] = (frames, loop)
        mk = {"dur": round(dur, 4)}
        for k in ("hand", "hit", "cancel", "again", "beats"):
            if k in m:
                mk[k] = m[k]
        if extra:
            mk.update(extra)
        marks[name] = mk
        low = min(h[1] for _, h in frames)
        high = max(h[1] for _, h in frames)
        print(
            f"  {name:<13} {dur:.2f}s ({len(frames):3d}f) | hips {low:.3f}..{high:.3f} | "
            f"short={settle.short*1000:4.1f}mm slide={st['slide_mm']:4.1f}mm | "
            f"minToe={st['min_toe']:.3f} minHand={st['min_hand']:.3f} | "
            f"maxStep={st['max_deg']:4.1f}° ({st['max_bone']})"
        )
        return frames

    # =========================================================================
    # 1. Catch Flame · Combo 1/3 (si_q1): Right Open-Palm Arc Sweep
    # =========================================================================
    M1 = dict(
        src="Sword_Regular_A + Open-Palm Swipe",
        dur=0.84, hit=0.30, cancel=0.42, again=0.62, hand="R",
    )
    s1 = GroundedLibClip("Sword_Regular_A", ref=0.0, depth=0.45, sway=0.28, turn_offset=-6.0, max_hips_y=0.81)
    warp1 = mono([(0.00, 0.02), (0.14, 0.10), (0.30, 0.24), (0.44, 0.34), (0.64, 0.41), (0.84, 0.433)])
    q1_r_rot0 = hand_mat("right", (0.35, 0.35, 0.85), (0.40, 0.70, -0.30))
    q1_r_rot1 = hand_mat("right", (-0.55, 0.45, 0.65), (0.20, 0.85, -0.35))
    q1_l_rot = hand_mat("left", (-0.35, 0.55, 0.72), (0.72, 0.40, 0.30))

    def pose_q1(t):
        p = calm_upper_base(s1.at(warp1(t)), weight=0.68)
        k_co = bump(t, 0.00, 0.11, 0.17, 0.27)
        u_sw = ease((t - 0.11) / 0.20)
        p = add_torso_rot(
            p,
            spine=(4.0 * u_sw, -8.0 * k_co + 13.0 * u_sw, 0.0),
            chest=(5.0 * u_sw, -8.0 * k_co + 12.0 * u_sw, -3.0 * u_sw),
            upper=(3.0 * u_sw, 8.0 * u_sw, 0.0),
            head=(-4.0 * u_sw, -16.0 * u_sw, 0.0),
            w=1.0,
        )
        # Keep right target smoothly sweeping outside chest so blend from IDLE never crosses singularity
        r_tgt = lerp_v((-0.14, -0.10, 0.26), (-0.30, 0.08, 0.34), u_sw)
        r_pole = slerp_vec((-0.80, -0.55, -0.25), (-0.75, -0.40, -0.40), u_sw)
        p = place_arm_ik(
            p, "right",
            lambda _R, P, tgt=r_tgt: rel_chest(P, *tgt),
            r_pole,
            hand_rot=slerp_m(q1_r_rot0, q1_r_rot1, u_sw),
            w=1.0,
            shoulder_euler=(-4.0, -4.0 + 12.0 * u_sw, -6.0),
        )
        p = place_arm_ik(
            p, "left",
            lambda _R, P: rel_chest(P, 0.16, -0.05, 0.23),
            (0.75, -0.55, -0.30),
            hand_rot=q1_l_rot,
            w=1.0,
            shoulder_euler=(4.0, 8.0, 4.0),
        )
        p = set_fingers(p, "right", "flat", 1.0)
        p = set_fingers(p, "left", "soft", 1.0)
        p = look_ahead(p, most=32.0)
        p = blend(IDLE, p, ease(t / 0.20))
        return blend(p, IDLE, ease((t - 0.50) / 0.34))

    done("si_q1", M1, pose_q1, extra={"at": at_of(pose_q1, M1["hit"], "R"), "src": M1["src"]})
    cut1 = pose_q1(M1["cancel"])

    # =========================================================================
    # 2. Bestial Sling · Combo 2/3 (si_q2): Mirrored Counter Seal Thrust (Left)
    # =========================================================================
    M2 = dict(
        src="Sword_Regular_B + Mirrored Punch_Cross + Spell_Simple_Shoot",
        dur=0.86, hit=0.30, cancel=0.42, again=0.62, hand="L",
    )
    c_cross = mj.Clip(os.path.join(LIB, "Punch_Cross.vrma"))
    c_sp_sh = mj.Clip(os.path.join(LIB, "Spell_Simple_Shoot.vrma"))
    warp2 = mono([(0.00, 0.10), (0.12, 0.18), (0.30, 0.30), (0.44, 0.48), (0.64, 0.76), (0.86, 0.96)])
    warp2_s = mono([(0.00, 0.00), (0.30, 0.25), (0.58, 0.48), (0.86, 0.50)])
    base2 = GroundedLibClip("Sword_Regular_B", ref=0.0, depth=0.38, rise=0.16, sway=0.28, turn_offset=8.0, max_hips_y=0.79)
    q2_l_rot = hand_mat("left", (0.0, 0.88, -0.45), (-0.1, 0.35, -0.92))
    q2_r_rot0 = hand_mat("right", (-0.30, 0.35, 0.80), (-0.40, 0.70, -0.20))
    q2_r_rot1 = hand_mat("right", (-0.45, -0.45, -0.70), (-0.65, 0.55, 0.20))

    def pose_q2(t):
        p = calm_upper_base(base2.at(min(0.52, t * 0.60)), weight=0.60)
        Lc, hc = c_cross.at(warp2(t))
        pc_m = mirror_pose(Pose(dict(Lc), hc))
        Ls, hs = c_sp_sh.at(warp2_s(t))
        ps = Pose(dict(Ls), hs)
        k_co = bump(t, 0.00, 0.09, 0.14, 0.20)
        u_hit = ease((t - 0.10) / 0.20)
        p = blend_upper(p, pc_m, 0.32)
        p = blend_upper(p, ps, 0.22 * u_hit)
        p = add_torso_rot(
            p,
            spine=(5.0 * u_hit, 11.0 * k_co - 14.0 * u_hit, 0.0),
            chest=(6.0 * u_hit, 11.0 * k_co - 13.0 * u_hit, 3.0 * u_hit),
            head=(-4.0 * u_hit, 14.0 * u_hit, 0.0),
            w=1.0,
        )
        l_tgt = lerp_v((0.20, -0.02, 0.10), (0.10, 0.06, 0.44), u_hit)
        r_tgt = lerp_v((-0.24, 0.02, 0.24), (-0.26, -0.10, -0.10), u_hit)
        p = place_arm_ik(
            p, "left",
            lambda _R, P, tgt=l_tgt: rel_chest(P, *tgt),
            (0.68, -0.48, -0.35),
            hand_rot=q2_l_rot,
            w=1.0,
            shoulder_euler=(6.0, 12.0 * u_hit, 4.0),
        )
        p = place_arm_ik(
            p, "right",
            lambda _R, P, tgt=r_tgt: rel_chest(P, *tgt),
            (-0.78, 0.25, -0.58),
            hand_rot=slerp_m(q2_r_rot0, q2_r_rot1, u_hit),
            w=1.0,
            shoulder_euler=(-4.0, -10.0 * u_hit, -4.0),
        )
        p = set_fingers(p, "left", "flat", 1.0)
        p = set_fingers(p, "right", "soft", 1.0)
        p = look_ahead(p, most=34.0)
        p = blend(cut1, p, ease(t / 0.18))
        return blend(p, IDLE, ease((t - 0.50) / 0.36))

    done("si_q2", M2, pose_q2, extra={"at": at_of(pose_q2, M2["hit"], "L"), "src": M2["src"]})

    # =========================================================================
    # 3. Lightning Spear · Combo 3/3 & Skill (si_spear): Gather Hold -> Explosive Hurl
    # =========================================================================
    M3 = dict(
        src="OverhandThrow + High Lightning Draw & Still-Point Hold",
        dur=1.14, hit=0.49, cancel=0.70, again=0.86, hand="R",
    )
    s_th = GroundedLibClip("OverhandThrow", ref=0.0, depth=0.58, rise=0.25, sway=0.38, turn_offset=4.0, max_hips_y=0.82)
    warp3 = mono([(0.00, 0.02), (0.18, 0.24), (0.35, 0.31), (0.50, 0.56), (0.70, 0.84), (0.92, 1.15), (1.14, 1.32)])
    sp_r_draw = hand_mat("right", (0.10, 0.55, 0.82), (0.85, 0.40, -0.20))
    sp_r_hurl = hand_mat("right", (0.00, 0.10, 0.99), (-0.15, 0.96, -0.10))
    sp_l_aim = hand_mat("left", (0.00, 0.85, 0.50), (0.00, 0.45, -0.88))
    sp_l_back = hand_mat("left", (0.40, -0.30, -0.75), (0.70, 0.60, 0.10))

    def pose_spear(t):
        p = calm_upper_base(s_th.at(warp3(t)), weight=0.65)
        u_throw = ease((t - 0.33) / 0.21)
        k_draw = 1.0 - u_throw
        quiver = math.sin(2.0 * math.pi * 11.0 * max(0.0, t - 0.18)) * 0.012 if 0.18 <= t <= 0.35 else 0.0

        p = add_torso_rot(
            p,
            spine=(-5.0 * k_draw + 10.0 * u_throw, -12.0 * k_draw + 14.0 * u_throw, 0.0),
            chest=(-8.0 * k_draw + 10.0 * u_throw, -14.0 * k_draw + 12.0 * u_throw, -4.0 * k_draw),
            upper=(-4.0 * k_draw, -6.0 * k_draw + 8.0 * u_throw, 0.0),
            neck=(5.0 * k_draw - 7.0 * u_throw, 10.0 * k_draw - 8.0 * u_throw, 0.0),
            head=(5.0 * k_draw - 10.0 * u_throw, 14.0 * k_draw - 14.0 * u_throw, 0.0),
            w=1.0,
        )
        # Right hand swings UP-OUT-FORWARD cleanly away from shoulder/head
        r_tgt = lerp_v((-0.24, 0.34 + quiver, -0.04 - quiver), (-0.08, 0.04, 0.45), u_throw)
        r_pole = slerp_vec((-0.82, 0.55, 0.25), (-0.75, 0.20, -0.45), u_throw)
        r_sh = (-10.0 * k_draw + 12.0 * u_throw, -12.0 * k_draw + 14.0 * u_throw, -14.0 * k_draw + 4.0 * u_throw)
        p = place_arm_ik(
            p, "right",
            lambda _R, P, tgt=r_tgt: rel_chest(P, *tgt),
            r_pole,
            hand_rot=slerp_m(sp_r_draw, sp_r_hurl, u_throw),
            w=1.0,
            shoulder_euler=r_sh,
        )

        # Left hand sweeps cleanly LOW-OUT (+X, -Y) back to counter-guard so pole stays well off axis!
        l_tgt = slerp_vec((0.12, 0.08, 0.42), (0.28, -0.22, -0.14), u_throw)
        if np.linalg.norm(l_tgt) > 0.01:
            l_tgt = l_tgt / np.linalg.norm(l_tgt) * (0.44 * (1.0 - u_throw) + 0.36 * u_throw)
        l_pole = slerp_vec((0.55, -0.65, -0.20), (0.85, 0.30, -0.45), u_throw)
        p = place_arm_ik(
            p, "left",
            lambda _R, P, tgt=l_tgt: rel_chest(P, *tgt),
            l_pole,
            hand_rot=slerp_m(sp_l_aim, sp_l_back, u_throw),
            w=1.0,
            shoulder_euler=(4.0 * k_draw - 4.0 * u_throw, 6.0 * k_draw - 10.0 * u_throw, 2.0),
        )
        p = set_fingers(p, "right", "flat" if u_throw > 0.55 else "grip", 1.0)
        p = set_fingers(p, "left", "flat" if u_throw < 0.45 else "soft", 1.0)
        p = look_ahead(p, most=36.0)
        p = blend(IDLE, p, ease(t / 0.22))
        return blend(p, IDLE, ease((t - 0.74) / 0.40))

    done("si_spear", M3, pose_spear, extra={"at": at_of(pose_spear, M3["hit"], "R"), "src": M3["src"]})

    # =========================================================================
    # 4. Sacred Prayer · Golden Vow (si_prayer): Solemn Clasp -> Radiant Sky Bloom
    # =========================================================================
    M4 = dict(
        src="Idle_Loop + Prayer Clasp -> Golden Vow Bloom",
        dur=1.40, hit=0.70, cancel=1.00, again=1.16, hand="B",
    )
    pr_r_clasp = hand_mat("right", (0.0, 0.72, 0.68), (-1.0, 0.0, 0.0))
    pr_r_bloom = hand_mat("right", (-0.25, 0.75, 0.60), (0.20, -0.58, 0.78))
    pr_l_clasp = hand_mat("left", (0.0, 0.72, 0.68), (1.0, 0.0, 0.0))
    pr_l_bloom = hand_mat("left", (0.82, 0.22, 0.52), (-0.15, -0.60, 0.78))

    def pose_prayer(t):
        k_clasp = bump(t, 0.02, 0.22, 0.50, 0.72)
        u_bloom = ease((t - 0.48) / 0.24)
        u_tip = bump(t, 0.46, 0.68, 0.98, 1.24)
        breath = math.sin(2.0 * math.pi * 1.5 * max(0.0, t - 0.70)) * 0.012 * u_bloom

        hips_dy = -0.036 * k_clasp + 0.012 * u_tip
        tip_deg = 12.0 * u_tip
        p = stand_pose_base(hips_dy=hips_dy, tip_l_deg=tip_deg, tip_r_deg=tip_deg)

        u_head_up = ease((t - 0.44) / 0.24)
        p = add_torso_rot(
            p,
            spine=(8.0 * k_clasp - 6.0 * u_bloom, 0.0, 0.0),
            chest=(8.0 * k_clasp - 9.0 * u_bloom, -6.0 * u_bloom, 0.0),
            upper=(4.0 * k_clasp - 8.0 * u_bloom, -6.0 * u_bloom, 0.0),
            neck=(6.0 * k_clasp - 6.0 * u_head_up, 0.0, 0.0),
            head=(14.0 * k_clasp - 10.0 * u_head_up, 4.0 * u_head_up, 0.0),
            w=1.0,
        )
        r_tgt = lerp_v((-0.055, -0.02, 0.26), (-0.28, 0.34 + breath, 0.20), u_bloom)
        r_pole = slerp_vec((-0.85, -0.55, -0.15), (-0.70, -0.25, -0.55), u_bloom)
        r_sh = (4.0 * (1.0 - u_bloom) - 12.0 * u_bloom, -10.0, -4.0 - 12.0 * u_bloom)

        l_tgt = lerp_v((0.055, -0.02, 0.26), (0.36, 0.12 - 0.6 * breath, 0.16), u_bloom)
        l_pole = slerp_vec((0.85, -0.55, -0.15), (0.65, -0.55, -0.50), u_bloom)
        l_sh = (4.0 * (1.0 - u_bloom) - 4.0 * u_bloom, 10.0, 4.0 + 4.0 * u_bloom)

        p = place_arm_ik(
            p, "right",
            lambda _R, P, tgt=r_tgt: rel_chest(P, *tgt),
            r_pole, hand_rot=slerp_m(pr_r_clasp, pr_r_bloom, u_bloom), w=1.0, shoulder_euler=r_sh,
        )
        p = place_arm_ik(
            p, "left",
            lambda _R, P, tgt=l_tgt: rel_chest(P, *tgt),
            l_pole, hand_rot=slerp_m(pr_l_clasp, pr_l_bloom, u_bloom), w=1.0, shoulder_euler=l_sh,
        )
        p = set_fingers(p, "left", "soft" if u_bloom > 0.45 else "flat", 1.0)
        p = set_fingers(p, "right", "soft" if u_bloom > 0.45 else "flat", 1.0)
        p = blend(IDLE, p, ease(t / 0.18))
        return blend(p, IDLE, ease((t - 1.04) / 0.36))

    done("si_prayer", M4, pose_prayer, extra={"at": at_of(pose_prayer, M4["hit"], "B"), "src": M4["src"]})

    # =========================================================================
    # 5 & 6. Sacred Seal Charge (si_charge_in -> si_charge seamless loop)
    # =========================================================================
    ch_l_rot = hand_mat("left", (0.0, 0.18, 0.98), (0.95, 0.25, 0.05))
    ch_r_rot = hand_mat("right", (0.0, 0.18, 0.98), (-0.95, 0.25, 0.05))

    def pose_charge_loop(t):
        ph = 2.0 * math.pi * (t / 1.20)
        pulse = math.sin(ph)
        breathe = math.cos(ph)
        tremor = math.sin(4.0 * ph) * 0.004
        p = stand_pose_base(hips_dy=-0.088 + 0.011 * breathe, z_shift=-0.03, step_left_u=1.0)
        p = add_torso_rot(
            p,
            spine=(9.0 + 1.4 * breathe, 0.0, 0.0),
            chest=(8.0 + 1.8 * breathe, 0.0, 0.0),
            upper=(4.0 + 1.0 * pulse, 0.0, 0.0),
            neck=(-6.0, 0.0, 0.0),
            head=(-11.0 - 1.5 * breathe, 0.0, 0.0),
            w=1.0,
        )
        gap = 0.112 + 0.016 * pulse + tremor
        vy = -0.02 + 0.012 * breathe
        p = place_arm_ik(
            p, "left",
            lambda _R, P, g=gap, y=vy: rel_chest(P, g, y, 0.28),
            (0.85, -0.42, -0.25),
            hand_rot=ch_l_rot,
            w=1.0,
            shoulder_euler=(6.0, 12.0, 4.0),
        )
        p = place_arm_ik(
            p, "right",
            lambda _R, P, g=gap, y=vy: rel_chest(P, -g, y, 0.28),
            (-0.85, -0.42, -0.25),
            hand_rot=ch_r_rot,
            w=1.0,
            shoulder_euler=(6.0, -12.0, -4.0),
        )
        p = set_fingers(p, "left", "claw", 1.0)
        p = set_fingers(p, "right", "claw", 1.0)
        return p

    charge_base = pose_charge_loop(0.0)
    MCI = dict(src="Sacred Seal Charge Enter", dur=0.36, hand="B")

    def pose_charge_in(t):
        u_s = ease((t - 0.04) / 0.26)
        p_foot = stand_pose_base(
            hips_dy=-0.088 * ease(t / 0.34),
            z_shift=-0.03 * ease(t / 0.34),
            step_left_u=u_s,
            step_left_lift=0.070,
        )
        p = blend(IDLE, charge_base, ease(t / 0.36))
        return Pose(p.L, p.hips, p_foot.feet)

    done(
        "si_charge_in", MCI, pose_charge_in,
        is_air=lambda t: 0.04 <= t <= 0.30,
        extra={"at": at_of(pose_charge_in, 0.36, "B"), "src": MCI["src"]},
    )

    MC = dict(src="Sustained Twin-Palm Charge Loop", dur=1.20, hand="B")
    done("si_charge", MC, pose_charge_loop, loop=True, extra={"at": at_of(pose_charge_loop, 0.30, "B"), "src": MC["src"]})

    # =========================================================================
    # 7. Wrath of Gold · Twin-Palm Blast (si_release): Compress -> Burst -> Recoil
    # =========================================================================
    MR = dict(
        src="Wrath of Gold Twin-Palm Release",
        dur=1.00, hit=0.22, cancel=0.60, again=0.78, hand="B",
    )
    rel_l_out = hand_mat("left", (0.35, 0.92, 0.12), (0.20, 0.22, -0.95))
    rel_r_out = hand_mat("right", (-0.35, 0.92, 0.12), (-0.20, 0.22, -0.95))

    def pose_release(t):
        k_in = bump(t, 0.00, 0.10, 0.13, 0.20)
        k_out = bump(t, 0.10, 0.22, 0.42, 0.68)
        k_rec = bump(t, 0.22, 0.34, 0.46, 0.72)

        hips_dy = -0.095 - 0.030 * k_in + 0.065 * k_out
        z_sh = -0.04 * k_in + 0.06 * k_out
        u_ret = ease((t - 0.64) / 0.32)
        p = stand_pose_base(
            hips_dy=hips_dy,
            z_shift=z_sh,
            step_left_u=1.0 - u_ret,
            step_left_lift=0.070,
        )
        p = add_torso_rot(
            p,
            spine=(11.0 * k_in + 12.0 * k_out - 8.0 * k_rec, 0.0, 0.0),
            chest=(10.0 * k_in + 10.0 * k_out - 10.0 * k_rec, 0.0, 0.0),
            upper=(6.0 * k_in - 6.0 * k_rec, 0.0, 0.0),
            head=(-10.0 * k_in - 16.0 * k_out + 4.0 * k_rec, 0.0, 0.0),
            w=1.0,
        )
        u_thrust = ease((t - 0.10) / 0.13)
        x_w = 0.085 * (1.0 - u_thrust) + 0.28 * u_thrust
        z_w = 0.19 * (1.0 - u_thrust) + 0.36 * u_thrust
        y_w = -0.03 * (1.0 - u_thrust) + 0.08 * u_thrust

        p = place_arm_ik(
            p, "left",
            lambda _R, P, x=x_w, y=y_w, z=z_w: rel_chest(P, x, y, z),
            (0.85, -0.35, -0.35),
            hand_rot=slerp_m(ch_l_rot, rel_l_out, u_thrust),
            w=1.0,
            shoulder_euler=(-4.0 * u_thrust, 12.0, 8.0 * u_thrust),
        )
        p = place_arm_ik(
            p, "right",
            lambda _R, P, x=x_w, y=y_w, z=z_w: rel_chest(P, -x, y, z),
            (-0.85, -0.35, -0.35),
            hand_rot=slerp_m(ch_r_rot, rel_r_out, u_thrust),
            w=1.0,
            shoulder_euler=(-4.0 * u_thrust, -12.0, -8.0 * u_thrust),
        )
        p = set_fingers(p, "left", "flat" if t > 0.16 else "claw", ease((t - 0.14) / 0.08) if t > 0.14 else 1.0)
        p = set_fingers(p, "right", "flat" if t > 0.16 else "claw", ease((t - 0.14) / 0.08) if t > 0.14 else 1.0)
        p = blend(charge_base, p, ease(t / 0.06))
        p_end = blend(p, IDLE, ease((t - 0.62) / 0.38))
        return Pose(p_end.L, p_end.hips, p.feet)

    done(
        "si_release", MR, pose_release,
        is_air=lambda t: 0.64 <= t <= 0.96,
        extra={"at": at_of(pose_release, MR["hit"], "B"), "src": MR["src"]},
    )

    # =========================================================================
    # 8. Fortissax's Sky-Plunge Stake (si_plunge): Ascent -> Apex Hang -> Dive Slam
    # =========================================================================
    dur_p = 1.56
    OFF_P, APEX_P, HANG_P, LAND_P, SLAM_P = 0.16, 0.52, 0.68, 0.90, 0.90
    MP = dict(
        src="NinjaJump_Start + Aerial Twin-Hand Stake + NinjaJump_Land",
        dur=dur_p, hit=SLAM_P, cancel=1.20, again=1.40, hand="R",
        beats={"takeoff": OFF_P, "apex": APEX_P, "hang": HANG_P, "slam": SLAM_P, "land": LAND_P},
    )
    c_nj = mj.Clip(os.path.join(LIB, "NinjaJump_Start.vrma"))
    c_nl = mj.Clip(os.path.join(LIB, "NinjaJump_Land.vrma"))
    warp_pnj = mono([(0.00, 0.02), (0.16, 0.24), (0.52, 0.72), (0.76, 0.90)])
    warp_pnl = mono([(0.70, 0.06), (0.90, 0.14), (1.10, 0.26), (1.56, 0.94)])
    pl_r_up = hand_mat("right", (-0.20, 0.85, 0.45), (0.85, 0.20, -0.30))
    pl_r_dn = hand_mat("right", (0.00, -0.92, 0.38), (-0.30, 0.35, -0.88))
    pl_l_up = hand_mat("left", (0.20, 0.85, 0.45), (-0.85, 0.20, -0.30))
    pl_l_dn = hand_mat("left", (0.65, 0.20, -0.72), (-0.30, 0.85, -0.30))

    def hips_y_plunge(t):
        if t <= OFF_P:
            u = ease(t / OFF_P)
            return IDLE_Y * (1.0 - 0.14 * math.sin(math.pi * u))
        if t <= APEX_P:
            u = ease((t - OFF_P) / (APEX_P - OFF_P))
            return IDLE_Y + 0.88 * (1.0 - (1.0 - u) ** 1.45)
        if t <= HANG_P:
            u = (t - APEX_P) / (HANG_P - APEX_P)
            return IDLE_Y + 0.88 - 0.03 * u
        if t <= LAND_P:
            u = (t - HANG_P) / (LAND_P - HANG_P)
            u_acc = u ** 1.55
            return (IDLE_Y + 0.85) * (1.0 - u_acc) + 0.64 * u_acc
        u = (t - LAND_P) / (dur_p - LAND_P)
        if u < 0.26:
            k = ease(u / 0.26)
            return 0.64 * (1.0 - k) + 0.55 * k
        k = ease((u - 0.26) / 0.74)
        return 0.55 * (1.0 - k) + IDLE_Y * k

    def _pose_plunge_raw(t):
        hx, hz = hips_xz_arc(t, OFF_P, LAND_P, dur_p)
        hy = hips_y_plunge(t)
        Ln, _ = c_nj.at(warp_pnj(t))
        pn = Pose(dict(Ln), np.array([hx, hy, hz]))
        Ll, _ = c_nl.at(warp_pnl(t))
        pl = Pose(dict(Ll), np.array([hx, hy, hz]))
        if t < LAND_P - 0.18:
            p = pn
        else:
            w_leg = ease((t - (LAND_P - 0.18)) / 0.18)
            w_all = ease((t - LAND_P) / 0.14)
            p_legs = blend_raw(pn, pl, w_leg)
            p = blend_upper(p_legs, blend_raw(pn, pl, w_all), 1.0)

        u_up = ease((t - 0.16) / 0.24)
        u_sl = ease((t - 0.64) / 0.28)
        k_arm = min(u_up, 1.0 - ease((t - 1.14) / 0.34))

        p = add_torso_rot(
            p,
            spine=(-8.0 * (1.0 - u_sl) + 14.0 * u_sl, -10.0 * (1.0 - u_sl) + 12.0 * u_sl, 0.0),
            chest=(-9.0 * (1.0 - u_sl) + 12.0 * u_sl, -10.0 * (1.0 - u_sl) + 10.0 * u_sl, 0.0),
            upper=(-4.0 * (1.0 - u_sl) + 4.0 * u_sl, 0.0, 0.0),
            neck=(4.0 * (1.0 - u_sl) - 10.0 * u_sl, 6.0 * (1.0 - u_sl) - 6.0 * u_sl, 0.0),
            head=(6.0 * (1.0 - u_sl) - 14.0 * u_sl, 8.0 * (1.0 - u_sl) - 10.0 * u_sl, 0.0),
            w=k_arm,
        )
        p_arm = p
        # Arc right hand OUTWARD (-X, +Z) cleanly during dive so elbow stays clear of shoulder singularity
        r_tgt_fn = lambda _R, P, us=u_sl: slerp_vec(
            rel_chest(P, -0.07, 0.38, 0.10) - P["upperChest"],
            np.array([-0.14, max(0.26, P["upperChest"][1] - 0.56) - P["upperChest"][1], 0.34]),
            us,
        ) + P["upperChest"]
        l_tgt_fn = lambda _R, P, us=u_sl: lerp_v(
            rel_chest(P, 0.07, 0.32, 0.14),
            rel_chest(P, 0.34, 0.10, -0.24),
            us,
        )
        p_arm = place_arm_ik(
            p_arm, "right", r_tgt_fn,
            slerp_vec((-0.78, 0.35, 0.50), (-0.82, 0.35, -0.35), u_sl),
            hand_rot=slerp_m(pl_r_up, pl_r_dn, u_sl),
            w=1.0,
            shoulder_euler=(-14.0 + 30.0 * u_sl, -8.0 + 18.0 * u_sl, -18.0 + 24.0 * u_sl),
        )
        p_arm = place_arm_ik(
            p_arm, "left", l_tgt_fn,
            slerp_vec((0.78, 0.35, 0.50), (0.75, 0.45, -0.45), u_sl),
            hand_rot=slerp_m(pl_l_up, pl_l_dn, u_sl),
            w=1.0,
            shoulder_euler=(-12.0 + 4.0 * u_sl, 8.0 - 20.0 * u_sl, 16.0 - 4.0 * u_sl),
        )
        p_arm = set_fingers(p_arm, "right", "grip", 1.0)
        p_arm = set_fingers(p_arm, "left", "soft" if u_sl > 0.6 else "grip", 1.0)
        p = blend_upper(p, p_arm, k_arm)
        p = blend_raw(IDLE_RAW, p, ease(t / 0.16))
        return blend_raw(p, IDLE_RAW, ease((t - 1.18) / (dur_p - 1.18)))

    _, _, tpl_yaw, tpl_tip = at._measure_pose_feet(_pose_plunge_raw(LAND_P))
    tpl_base = {"left": np.array([0.17, GROUND, 0.18]), "right": np.array([-0.19, GROUND, -0.26])}

    def pose_plunge(t):
        p = _pose_plunge_raw(t)
        if t <= OFF_P * 0.6:
            w_ik = 1.0 - ease(t / (OFF_P * 0.6))
            stand_feet = {s: (IDLE_TOE[s].copy(), mc.foot_turned(s, IDLE_YAW[s]), None) for s in SIDES}
            p = ik_blend(p, stand_feet, w_ik)
        elif t >= LAND_P:
            w_ik = ease((t - LAND_P) / 0.10)
            feet = at._step_to_idle_feet(tpl_base, tpl_yaw, tpl_tip, t, LAND_P, LAND_P + 0.18, dur_p - 0.02, step_lift=0.075)
            p = ik_blend(p, feet, w_ik)
        return p

    n_p = int(round(dur_p * FPS)) + 1
    path_p, lift_p = [], []
    FAR_P = 2.00
    for i in range(n_p):
        t = i / FPS
        if t <= OFF_P:
            z = 0.0
        elif t >= LAND_P:
            z = FAR_P
        else:
            u = (t - OFF_P) / (LAND_P - OFF_P)
            z = FAR_P * (1.0 - (1.0 - u) ** 1.32)
        path_p += [0.0, round(z, 4)]
        lift_p.append(round(max(0.0, hips_y_plunge(t) - IDLE_Y) / HH, 4))

    done(
        "si_plunge", MP, pose_plunge, dur=dur_p,
        is_air=lambda t: t < LAND_P + 0.10 or t > LAND_P + 0.18,
        extra={"at": at_of(pose_plunge, SLAM_P, "R"), "path": path_p, "lift": lift_p, "src": MP["src"]},
    )

    notes.append("//   si_q1        Catch Flame Combo 1/3 (Sword_Regular_A + Right Open-Palm Sweep)")
    notes.append("//   si_q2        Bestial Sling Combo 2/3 (Sword_Regular_B + Punch_Cross + Spell_Simple_Shoot)")
    notes.append("//   si_spear     Lightning Spear Combo 3/3 (OverhandThrow + High Hold & Hurl)")
    notes.append("//   si_prayer    Sacred Prayer / Golden Vow (Bow Clasp -> Sky Benediction)")
    notes.append("//   si_charge_in Sacred Seal Charge Enter (Wide Stance Twin-Hand Orb Cup)")
    notes.append("//   si_charge    Sustained Twin-Palm Charge Loop (1.20s seamless periodic loop)")
    notes.append("//   si_release   Wrath of Gold Release (Compress -> Twin-Palm Blast & Recoil)")
    notes.append("//   si_plunge    Fortissax Sky-Plunge Stake (NinjaJump_Start + Overhead Hang + NinjaJump_Land)")
    return clips, marks, notes


def main():
    print(f"Building custom Quaternius CC0 Souls-Anime incantation animations at {FPS} fps:")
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
        "// souls-magic-anim.js: written by tools/make-souls-magic-anim.py; do not edit by hand.\n"
        "// 8 custom 60 fps Souls-Anime incantation animations synthesized 100% from Quaternius UAL 1+2 (CC0)\n"
        "// in assets/animations/vrma/, posed on Vivi's proportions with 2-bone arm/leg IK.\n"
        "// Hips path & lift in hips heights.\n"
        + "\n".join(notes) + "\n"
    )
    out = os.path.join(REPO, "souls-magic-anim.js")
    with open(out, "w", encoding="utf-8") as fh:
        fh.write(
            head
            + "export const CHARACTER_ANIM = " + json.dumps(anim, separators=(",", ":")) + ";\n"
            + "export const SOULS_MAGIC_CASTS = " + json.dumps(casts, separators=(",", ":")) + ";\n"
        )
    print(f"wrote {out} ({os.path.getsize(out) // 1024} KB)")


if __name__ == "__main__":
    main()
