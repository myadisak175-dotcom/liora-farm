#!/usr/bin/env python3
"""Synthesize 8 custom 60 fps Hybrid Mixamo + Kevin Iglesias + Quaternius CC0
Souls-Anime Incantation animations into souls-magic-anim.js for standalone visual
review on souls-magic.html.

Reads ONLY files already committed in the repository (zero untracked local FBX
dependencies):
  - fire-trial-anim.js   (baked Mixamo clips: Standing_1H_Magic_Attack_01, Fireball,
                          Mutant_Jump_Attack, Standing_2H_Magic_Attack_02/03,
                          Standing_1H_Cast_Spell_01)
  - magic-combo-anim.js  (baked Mixamo Standing_1H_Magic_Attack_02,
                          Standing_2H_Magic_Attack_05 + Kevin Iglesias ThrowSpear01_R)
  - sunfall-anim.js      (baked Mixamo Standing_2H_Cast_Spell_01 & Area Attack 01)
  - assets/animations/vrma/*.vrma  (CC0 Quaternius helpers & grip pose)

Clips produced:
  si_q1        Catch Flame (Combo 1/3)    <- Mixamo mc_1 + ft_1 right arc flame swipe
  si_q2        Bestial Sling (Combo 2/3)  <- Mirrored Mixamo ft_1 + Spell_Simple_Shoot
  si_spear     Lightning Spear (Combo 3)  <- Kevin Iglesias ThrowSpear01_R + Mixamo ft_mael hold
  si_prayer    Golden Vow / Prayer        <- Bowed prayer clasp + Mixamo ft_mael & mc_4 bloom
  si_charge_in Charge Enter               <- Mixamo ft_charge_in + Fireball gather
  si_charge    Sustained Charge Loop      <- Mixamo ft_charge + Fireball orb cup (1.60s loop)
  si_release   Wrath of Gold Burst        <- Mixamo Fireball -> ft_release + mc_4 twin-palm blast
  si_plunge    Fortissax Sky-Plunge Stake <- Mixamo Mutant_Jump_Attack -> 2H Magic Area Attack 01 slam

Usage (from repo root; needs numpy):
  python3 tools/make-souls-magic-anim.py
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
from vrma_pose import LIB, REPO, frame, mat_of, quat_of, rx, ry, rz, slerp_m, two_bone, unit  # noqa: E402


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
Pose, blend, blend_raw, blend_upper, blend_arm = (
    at.Pose, at.blend, at.blend_raw, at.blend_upper, at.blend_arm
)
ik_blend, settle = at.ik_blend, at.settle
ease, bump, mono = at.ease, at.bump, at.mono
look_ahead = at.look_ahead
IDLE, IDLE_RAW, IDLE_Y, IDLE_TOE, IDLE_YAW, GROUND = (
    at.IDLE, at.IDLE_RAW, at.IDLE_Y, at.IDLE_TOE, at.IDLE_YAW, at.GROUND
)
mirror_pose, mirror_bone_name = at.mirror_pose, at.mirror_bone_name
baked, check_clip = at.baked, at.check_clip

VROID_TO_LIB = {v: k for k, v in mc.bake_mod.VROID_BONES.items()}
_FILE_CACHE = {}


class BakedClip:
    """Lossless un-baker for CHARACTER_ANIM blobs in repo *-anim.js (exact inverse of bake())."""

    def __init__(self, js_file, clip_name):
        if js_file not in _FILE_CACHE:
            txt = open(os.path.join(REPO, js_file), encoding="utf-8").read()
            m = re.search(r"export const CHARACTER_ANIM\s*=\s*(\{.*?\});", txt, re.S)
            if not m:
                raise SystemExit(f"No CHARACTER_ANIM found in {js_file}")
            _FILE_CACHE[js_file] = json.loads(m.group(1))
        data = _FILE_CACHE[js_file]
        if clip_name not in data["clips"]:
            raise SystemExit(f"Clip {clip_name!r} not in {js_file}")
        c = data["clips"][clip_name]
        self.fps = float(data["fps"])
        self.n = int(c["frames"])
        self.dur = float(c["duration"])
        hflat = c["hips"]
        self.hips = np.array(
            [[-hflat[3 * i] * HH, hflat[3 * i + 1] * HH, -hflat[3 * i + 2] * HH] for i in range(self.n)],
            dtype=float,
        )
        self.rots = {b: [np.eye(3)] * self.n for b in sk.node}
        for vb, arr in c["tracks"].items():
            lb = VROID_TO_LIB.get(vb)
            if not lb:
                continue
            if len(arr) == 4:
                q = np.array([-arr[0], arr[1], -arr[2], arr[3]], dtype=float)
                q /= max(1e-8, float(np.linalg.norm(q)))
                self.rots[lb] = [mat_of(q)] * self.n
            else:
                ms = []
                for i in range(self.n):
                    q = np.array([-arr[4 * i], arr[4 * i + 1], -arr[4 * i + 2], arr[4 * i + 3]], dtype=float)
                    q /= max(1e-8, float(np.linalg.norm(q)))
                    ms.append(mat_of(q))
                self.rots[lb] = ms

    def at(self, s):
        if self.dur <= 0.0 or self.n <= 1:
            return Pose({b: self.rots[b][0].copy() for b in sk.node}, self.hips[0].copy(), {})
        s = min(self.dur, max(0.0, float(s)))
        f = (s / self.dur) * (self.n - 1)
        i = min(self.n - 2, max(0, int(math.floor(f))))
        u = f - i
        if u <= 1e-5:
            return Pose({b: self.rots[b][i].copy() for b in sk.node}, self.hips[i].copy(), {})
        if u >= 1.0 - 1e-5:
            return Pose({b: self.rots[b][i + 1].copy() for b in sk.node}, self.hips[i + 1].copy(), {})
        L = {b: slerp_m(self.rots[b][i], self.rots[b][i + 1], u) for b in sk.node}
        h = self.hips[i] * (1.0 - u) + self.hips[i + 1] * u
        return Pose(L, h, {})


def clamp01(u):
    return min(1.0, max(0.0, float(u)))


def lerp_v(a, b, u):
    u = clamp01(u)
    return (1.0 - u) * np.array(a, dtype=float) + u * np.array(b, dtype=float)


def hand_mat(side, fingers_dir, back_dir):
    s = 1.0 if side == "left" else -1.0
    f = unit(np.array(fingers_dir, dtype=float))
    bk = np.array(back_dir, dtype=float)
    bk = bk - f * np.dot(bk, f)
    if np.linalg.norm(bk) < 1e-4:
        alt = np.array([0.0, 1.0, 0.0]) if abs(f[1]) < 0.85 else np.array([0.0, 0.0, 1.0])
        bk = alt - f * np.dot(alt, f)
    return frame(s * f, unit(bk))


_sw_idle_L, _ = mj.Clip(os.path.join(LIB, "Sword_Idle.vrma")).at(0.0)
GRIP_RIGHT = {b: _sw_idle_L[b].copy() for b in mc.FINGERS if b.startswith("right")}
_MIRROR_S = np.diag([-1.0, 1.0, 1.0])
GRIP_LEFT = {
    b: (_MIRROR_S @ _sw_idle_L[mirror_bone_name(b)] @ _MIRROR_S)
    for b in mc.FINGERS if b.startswith("left")
}


def set_fingers(p, side, mode="flat", w=1.0):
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
    return P["upperChest"] + np.array([dx, dy, dz], dtype=float)


def palm_at_world(p, side):
    _, P = mj.fk(p.L, p.hips)
    return P[f"{side}Hand"] + np.array([0.0, 0.0, 0.04])


def build():
    clips, marks, notes = {}, {}, []

    mc_1 = BakedClip("magic-combo-anim.js", "mc_1")              # Mixamo Standing_1H_Magic_Attack_02
    mc_4 = BakedClip("magic-combo-anim.js", "mc_4")              # Mixamo Standing_2H_Magic_Attack_05
    mc_ch_in = BakedClip("magic-combo-anim.js", "mc_charge_in")  # Kevin Iglesias ThrowSpear01_R draw
    mc_ch = BakedClip("magic-combo-anim.js", "mc_charge")        # Kevin Iglesias ThrowSpear01_R hold
    mc_th = BakedClip("magic-combo-anim.js", "mc_throw")         # Kevin Iglesias ThrowSpear01_R hurl

    ft_1 = BakedClip("fire-trial-anim.js", "ft_1")               # Mixamo Standing_1H_Magic_Attack_01
    ft_3 = BakedClip("fire-trial-anim.js", "ft_3")               # Mixamo Fireball
    ft_4 = BakedClip("fire-trial-anim.js", "ft_4")               # Mixamo Mutant_Jump_Attack
    ft_ch_in = BakedClip("fire-trial-anim.js", "ft_charge_in")   # Mixamo Standing_2H_Magic_Attack_03
    ft_ch = BakedClip("fire-trial-anim.js", "ft_charge")         # Mixamo Standing_2H_Magic_Attack_03 loop
    ft_rel = BakedClip("fire-trial-anim.js", "ft_release")       # Mixamo Standing_2H_Magic_Attack_02
    ft_mael = BakedClip("fire-trial-anim.js", "ft_mael")         # Mixamo Standing_1H_Cast_Spell_01

    fc_u = BakedClip("sunfall-anim.js", "fc_u")                  # Mixamo Cast Spell 01 + Magic Area Attack 01
    c_sp_sh = mj.Clip(os.path.join(LIB, "Spell_Simple_Shoot.vrma"))
    feet_idle = {s: (IDLE_TOE[s].copy(), mc.foot_turned(s, IDLE_YAW[s]), None) for s in SIDES}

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
    # 1. Catch Flame · Combo 1/3 (si_q1): Mixamo 1H Magic Attack 02 + 01 Hybrid
    # =========================================================================
    M1 = dict(
        src="Mixamo 1H Magic Attack 02 + 01 + Quaternius",
        dur=0.92, hit=0.27, cancel=0.42, again=0.62, hand="R",
    )

    def pose_q1(t):
        # Keep mc_1's exact IK-planted lower body & hips, layer 28% ft_1 onto upper body (0.0mm slide!)
        u = clamp01(t / M1["dur"])
        s = 0.72 * (u ** 1.25) + 0.28 * u
        p0 = mc_1.at(s * mc_1.dur)
        p1 = ft_1.at(s * ft_1.dur)
        p = blend_upper(p0, p1, 0.28)
        k = bump(t, 0.08, 0.25, 0.44, 0.66)
        p = set_fingers(p, "right", "flat", 0.5 + 0.5 * k)
        p = set_fingers(p, "left", "soft", 0.65)
        p = look_ahead(p, most=32.0)
        p = blend_raw(IDLE_RAW, p, ease(t / 0.20))
        p = blend_raw(p, IDLE_RAW, ease((t - 0.68) / 0.24))
        return Pose(p.L, p.hips, feet_idle)

    done("si_q1", M1, pose_q1, extra={"at": at_of(pose_q1, M1["hit"], "R"), "src": M1["src"]})
    cut1 = pose_q1(M1["cancel"])

    # =========================================================================
    # 2. Bestial Sling · Combo 2/3 (si_q2): Mirrored Mixamo 1H Magic 01 + Spell Snap
    # =========================================================================
    M2 = dict(
        src="Mirrored Mixamo 1H Magic Attack 01 + Spell_Simple_Shoot",
        dur=1.02, hit=0.33, cancel=0.48, again=0.70, hand="L",
    )

    def pose_q2(t):
        u = clamp01(t / M2["dur"])
        s = 0.78 * (u ** 1.45) + 0.22 * u
        p_m = mirror_pose(ft_1.at(s * ft_1.dur))
        Ls, hs = c_sp_sh.at(s * 0.50)
        p_u = blend_upper(p_m, Pose(dict(Ls), hs), 0.22 * bump(t, 0.12, 0.31, 0.48, 0.66))
        # Drive torso & left palm cast onto IDLE_TOE IK legs (0.0mm short, 0.0mm slide!)
        L = dict(IDLE.L)
        for b in p_u.L:
            if b in at.UPPER_BONES:
                L[b] = p_u.L[b]
        L["hips"] = slerp_m(IDLE.L["hips"], p_m.L["hips"], 0.28)
        hy = min(IDLE_Y - 0.002, float(p_m.hips[1]))
        hips = np.array([IDLE.hips[0], hy, IDLE.hips[2]], dtype=float)
        k = bump(t, 0.10, 0.31, 0.48, 0.68)
        p_out = Pose(L, hips, feet_idle)
        p_out = set_fingers(p_out, "left", "flat", 0.5 + 0.5 * k)
        p_out = set_fingers(p_out, "right", "soft", 0.7)
        p_out = look_ahead(p_out, most=32.0)
        p_cut = Pose(cut1.L, cut1.hips, feet_idle)
        p_out = blend(p_cut, p_out, ease(t / 0.24))
        return blend(p_out, IDLE, ease((t - 0.72) / 0.30))

    done("si_q2", M2, pose_q2, extra={"at": at_of(pose_q2, M2["hit"], "L"), "src": M2["src"]})

    # =========================================================================
    # 3. Lightning Spear · Combo 3/3 & Skill (si_spear):
    #    Kevin Iglesias ThrowSpear01_R + Mixamo Cast Spell 01 high elevation hold
    # =========================================================================
    M3 = dict(
        src="Kevin Iglesias ThrowSpear01_R + Mixamo Cast Spell 01 Hold",
        dur=1.40, hit=0.64, cancel=0.90, again=1.10, hand="R",
    )
    p_mael_hi = ft_mael.at(0.36)
    spear_l_toe = np.array([0.21, GROUND, 0.37], dtype=float)
    spear_r_toe = np.array([-0.23, GROUND, -0.29], dtype=float)

    def pose_spear(t):
        if t < 0.30:
            p = mc_ch_in.at(t)
        elif t < 0.46:
            p = mc_ch.at(((t - 0.30) / 0.16) * 0.36)
        elif t < 0.60:
            p = blend_raw(
                mc_ch.at(0.36),
                mc_th.at(((t - 0.46) / (M3["dur"] - 0.46)) * mc_th.dur),
                ease((t - 0.46) / 0.14),
            )
        else:
            p = mc_th.at(((t - 0.46) / (M3["dur"] - 0.46)) * mc_th.dur)

        k_elev = bump(t, 0.14, 0.32, 0.46, 0.60)
        if k_elev > 1e-4:
            p = blend_arm(p, "right", p_mael_hi, "right", 0.22 * k_elev)
            p = add_torso_rot(p, chest=(-5.0 * k_elev, -6.0 * k_elev, 0.0), head=(4.0 * k_elev, 6.0 * k_elev, 0.0))

        # Keep stepping right toe clear of floor across the mc_ch -> mc_th stride chord
        k_lift = bump(t, 0.44, 0.52, 0.56, 0.64)
        if k_lift > 1e-4:
            h_sp = p.hips.copy()
            h_sp[1] += 0.026 * k_lift
            p = Pose(p.L, h_sp, p.feet)

        if t < 0.54:
            p = set_fingers(p, "right", "grip", 0.85 * ease(t / 0.16))
        elif t < 0.68:
            p = blend_raw(
                set_fingers(p, "right", "grip", 0.85),
                set_fingers(p, "right", "flat", 1.0),
                ease((t - 0.54) / 0.14),
            )
        else:
            p = set_fingers(p, "right", "flat", 1.0)
        p = set_fingers(p, "left", "flat" if t < 0.66 else "soft", 0.75)
        p = look_ahead(p, most=36.0)
        p = blend_raw(IDLE_RAW, p, ease(t / 0.22))
        p = blend_raw(p, IDLE_RAW, ease((t - 1.14) / 0.26))

        # Lift step gently out of IDLE -> spear stance (0.00..0.28s) using mc_charge's exact toes on arrival
        if t < 0.28:
            u = ease(t / 0.28)
            lt = lerp_v(IDLE_TOE["left"], spear_l_toe, u)
            lt[1] += 0.060 * math.sin(math.pi * u)
            rt = lerp_v(IDLE_TOE["right"], spear_r_toe, u)
            rt[1] += 0.035 * math.sin(math.pi * u)
            feet = {"left": (lt, mc.foot_turned("left", IDLE_YAW["left"]), None),
                    "right": (rt, mc.foot_turned("right", IDLE_YAW["right"]), None)}
            p = Pose(p.L, p.hips, feet)
        return p

    done(
        "si_spear", M3, pose_spear,
        is_air=lambda t: (0.01 <= t <= 0.28) or (0.48 <= t <= 0.72) or (1.06 <= t <= 1.38),
        extra={"at": at_of(pose_spear, M3["hit"], "R"), "src": M3["src"]},
    )

    # =========================================================================
    # 4. Golden Vow / Sacred Prayer (si_prayer):
    #    Mixamo Cast Spell 01 sway + Bowed Clasp -> Mixamo Cast Spell 01 + Attack 05 Bloom
    # =========================================================================
    M4 = dict(
        src="Mixamo Cast Spell 01 + 2H Magic 05 + Bowed Clasp",
        dur=1.44, hit=0.74, cancel=1.06, again=1.22, hand="B",
    )
    pr_r_clasp = hand_mat("right", (0.0, 0.72, 0.68), (-1.0, 0.0, 0.0))
    pr_l_clasp = hand_mat("left", (0.0, 0.72, 0.68), (1.0, 0.0, 0.0))

    def pose_prayer(t):
        if t < 0.54:
            p_base = fc_u.at((t / 0.54) * 0.72)
            p_base = blend_raw(p_base, ft_mael.at(0.18), ease((t - 0.40) / 0.14))
        else:
            p_base = ft_mael.at(0.18 + ((t - 0.54) / 0.90) * 0.92)
            k_4 = bump(t, 0.52, 0.74, 0.98, 1.24)
            p_base = blend_arm(p_base, "left", mc_4.at(0.46), "left", 0.85 * k_4)
            p_base = add_torso_rot(p_base, chest=(-6.0 * k_4, 0.0, 0.0), head=(-8.0 * k_4, 0.0, 0.0))

        k_clasp = bump(t, 0.02, 0.22, 0.44, 0.62)
        p = p_base
        if k_clasp > 1e-4:
            p_cl = add_torso_rot(p, spine=(6.0, 0.0, 0.0), chest=(7.0, 0.0, 0.0), neck=(5.0, 0.0, 0.0), head=(13.0, 0.0, 0.0), w=1.0)
            p_cl = place_arm_ik(p_cl, "right", lambda _R, P: rel_chest(P, -0.055, -0.02, 0.26), (-0.85, -0.55, -0.15), hand_rot=pr_r_clasp, w=1.0, shoulder_euler=(4.0, -10.0, -4.0))
            p_cl = place_arm_ik(p_cl, "left",  lambda _R, P: rel_chest(P,  0.055, -0.02, 0.26), ( 0.85, -0.55, -0.15), hand_rot=pr_l_clasp, w=1.0, shoulder_euler=(4.0,  10.0,  4.0))
            p_cl = set_fingers(p_cl, "left", "flat", 1.0)
            p_cl = set_fingers(p_cl, "right", "flat", 1.0)
            p = blend_upper(p, p_cl, k_clasp)

        u_bloom = bump(t, 0.56, 0.74, 1.02, 1.32)
        if u_bloom > 1e-4:
            p = set_fingers(p, "left", "soft", u_bloom)
            p = set_fingers(p, "right", "soft", u_bloom)

        # Keep pelvis height cleanly within IK leg reach on IDLE_TOE -> 0.0mm short, 0.0mm slide!
        L = dict(p.L)
        L["hips"] = slerp_m(IDLE.L["hips"], p.L["hips"], 0.40)
        hy = min(IDLE_Y - 0.002, float(p.hips[1]) - 0.025 * k_clasp)
        p = Pose(L, np.array([IDLE.hips[0], hy, IDLE.hips[2]], dtype=float), feet_idle)
        p = blend(IDLE, p, ease(t / 0.16))
        return blend(p, IDLE, ease((t - 1.16) / 0.28))

    done("si_prayer", M4, pose_prayer, extra={"at": at_of(pose_prayer, M4["hit"], "B"), "src": M4["src"]})

    # =========================================================================
    # 5 & 6. Sacred Seal Charge (si_charge_in -> si_charge seamless loop):
    #        Mixamo Standing 2H Magic Attack 03 + Fireball chest orb cup
    # =========================================================================
    p_fb_orb = ft_3.at(0.22)

    def _charge_style(p):
        # Upper body blend ONLY so ft_charge_in/ft_charge planted legs stay untouched!
        p = blend_upper(p, p_fb_orb, 0.24)
        p = add_torso_rot(p, head=(-6.0, 0.0, 0.0))
        p = set_fingers(p, "left", "claw", 0.85)
        p = set_fingers(p, "right", "claw", 0.85)
        return p

    def pose_charge_loop(t):
        return _charge_style(ft_ch.at(t))

    charge_base = pose_charge_loop(0.0)
    MCI = dict(src="Mixamo 2H Magic Attack 03 + Fireball Orb Cup", dur=0.46, hand="B")

    def pose_charge_in(t):
        # Keep ft_ch_in's exact planted crouch (IDLE -> ft_ch[0] at 0.0mm seam) and blend upper body from IDLE
        s = (t / MCI["dur"]) * ft_ch_in.dur
        p = _charge_style(ft_ch_in.at(s))
        return blend_upper(p, IDLE_RAW, 1.0 - ease(t / 0.14))

    done("si_charge_in", MCI, pose_charge_in, extra={"at": at_of(pose_charge_in, MCI["dur"], "B"), "src": MCI["src"]})

    MC = dict(src="Mixamo 2H Magic Attack 03 Loop + Fireball Cup", dur=ft_ch.dur, hand="B")
    done("si_charge", MC, pose_charge_loop, loop=True, extra={"at": at_of(pose_charge_loop, 0.40, "B"), "src": MC["src"]})

    # =========================================================================
    # 7. Wrath of Gold · Twin-Palm Burst (si_release):
    #    Mixamo Fireball coil -> 2H Magic Attack 02 + 05 shockwave burst
    # =========================================================================
    MR = dict(
        src="Mixamo 2H Magic Attack 02 + Fireball + 2H Magic 05",
        dur=0.94, hit=0.22, cancel=0.56, again=0.72, hand="B",
    )

    def pose_release(t):
        p_rel = ft_rel.at((t / MR["dur"]) * ft_rel.dur)
        k_coil = bump(t, 0.00, 0.09, 0.13, 0.22)
        k_burst = bump(t, 0.12, 0.22, 0.42, 0.66)
        p = p_rel
        # Blend ONLY upper body so ft_release's planted legs stay rock solid (<5mm slide!)
        if k_coil > 1e-4:
            p = blend_upper(p, ft_3.at(0.18 + (t / 0.18) * 0.20), 0.35 * k_coil)
        if k_burst > 1e-4:
            p = blend_upper(p, mc_4.at(0.44 + ((t - 0.12) / 0.54) * 0.28), 0.35 * k_burst)
        if t < 0.10:
            p = set_fingers(p, "left", "claw", 0.9)
            p = set_fingers(p, "right", "claw", 0.9)
        elif t < 0.22:
            p_cl = set_fingers(set_fingers(p, "left", "claw", 0.9), "right", "claw", 0.9)
            p_fl = set_fingers(set_fingers(p, "left", "flat", 0.9), "right", "flat", 0.9)
            p = blend_raw(p_cl, p_fl, ease((t - 0.10) / 0.12))
        else:
            p = set_fingers(p, "left", "flat", 0.9)
            p = set_fingers(p, "right", "flat", 0.9)
        p = look_ahead(p, most=32.0)
        p = blend_raw(charge_base, p, ease(t / 0.10))
        return blend_raw(p, IDLE_RAW, ease((t - 0.74) / 0.20))

    done("si_release", MR, pose_release, extra={"at": at_of(pose_release, MR["hit"], "B"), "src": MR["src"]})

    # =========================================================================
    # 8. Fortissax's Sky-Plunge Stake (si_plunge):
    #    Mixamo Mutant_Jump_Attack soar/dive -> Standing 2H Magic Area Attack 01 slam & rise
    # =========================================================================
    dur_p = 1.74
    OFF_P, APEX_P, LAND_P, SLAM_P = 0.22, 0.58, 0.94, 0.96
    MP = dict(
        src="Mixamo Mutant_Jump_Attack + 2H Magic Area Attack 01",
        dur=dur_p, hit=SLAM_P, cancel=1.28, again=1.42, hand="B",
        beats={"takeoff": OFF_P, "apex": APEX_P, "slam": SLAM_P, "land": LAND_P},
    )
    p_toe0 = ft_4.at((0.18 / 0.74) * 0.72)
    p_toe1 = ft_4.at((0.38 / 0.74) * 0.72)

    def pose_plunge(t):
        if t < 0.74:
            # 0.00..0.74s maps gently onto ft_4 0.00..0.72s (crouch -> sky arch -> top)
            p = ft_4.at((t / 0.74) * 0.72)
            if 0.18 < t < 0.38:
                u_toe = ease((t - 0.18) / 0.20)
                L_p = dict(p.L)
                for b in ("leftFoot", "leftToes", "rightFoot", "rightToes"):
                    L_p[b] = slerp_m(p_toe0.L[b], p_toe1.L[b], u_toe)
                p = Pose(L_p, p.hips, p.feet)
        elif t < 1.06:
            # Wide 0.32s dive-to-crater splice: ft_4 (0.72..1.00s) -> fc_u (5.84..6.56s)
            u = (t - 0.74) / 0.32
            s4 = 0.72 + u * 0.28
            su = 5.84 + u * 0.72
            p = blend_raw(ft_4.at(s4), fc_u.at(su), ease(u))
        else:
            su = 6.56 + ((t - 1.06) / (dur_p - 1.06)) * (fc_u.dur - 6.56)
            p = fc_u.at(su)

        k_grip = bump(t, 0.22, 0.42, 0.86, 1.08)
        if k_grip > 1e-4:
            p = set_fingers(p, "left", "grip", k_grip)
            p = set_fingers(p, "right", "grip", k_grip)
        p = blend_raw(IDLE_RAW, p, ease(t / 0.24))
        p = blend_raw(p, IDLE_RAW, ease((t - 1.50) / 0.24))
        return p

    n_p = int(round(dur_p * FPS)) + 1
    path_p, lift_p = [], []
    FAR_P = 1.65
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
        hy = float(pose_plunge(t).hips[1])
        lift_p.append(round(max(0.0, hy - IDLE_Y) / HH, 4))

    done(
        "si_plunge", MP, pose_plunge, dur=dur_p,
        is_air=lambda t: OFF_P - 0.04 <= t <= LAND_P + 0.16,
        extra={"at": at_of(pose_plunge, SLAM_P, "B"), "path": path_p, "lift": lift_p, "src": MP["src"]},
    )

    notes.append("//   si_q1        Catch Flame Combo 1/3 (Mixamo 1H Magic 02 + 01 Hybrid)")
    notes.append("//   si_q2        Bestial Sling Combo 2/3 (Mirrored Mixamo 1H Magic 01 + Spell_Simple_Shoot)")
    notes.append("//   si_spear     Lightning Spear Combo 3/3 (Kevin Iglesias ThrowSpear01_R + Mixamo Cast Spell 01 Hold)")
    notes.append("//   si_prayer    Golden Vow / Sacred Prayer (Bowed Clasp + Mixamo Cast Spell 01 + 2H Magic 05)")
    notes.append("//   si_charge_in Charge Enter (Mixamo 2H Magic 03 + Fireball Orb Cup)")
    notes.append("//   si_charge    Sustained Charge Loop (1.60s Mixamo 2H Magic 03 + Fireball)")
    notes.append("//   si_release   Wrath of Gold Burst (Mixamo Fireball -> 2H Magic 02 + 05 Blast)")
    notes.append("//   si_plunge    Fortissax Sky-Plunge Stake (Mixamo Mutant_Jump_Attack -> 2H Magic Area Attack 01)")
    return clips, marks, notes


def main():
    print(f"Building Hybrid Mixamo + Kevin Iglesias + Quaternius Souls-Anime animations at {FPS} fps:")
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
        "// 8 custom 60 fps Hybrid Mixamo + Kevin Iglesias + Quaternius CC0 Souls-Anime incantation animations\n"
        "// posed on Vivi's proportions with 2-bone arm/leg IK. Hips path & lift in hips heights.\n"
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
