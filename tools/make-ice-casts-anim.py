#!/usr/bin/env python3
"""Make her ice combo for the VFX gym (vfx-gym.html, ❄️ น้ำแข็ง, the คอมโบ button) into ice-casts-anim.js: how her body goes
through the ice's basic combo: ballet.

Asked for on 6 Dec 2026 ("คอมโบพื้นฐาน ของ ท่า น้ำแข็ง เหมือน กับ ของท่า น้ำ"; needles 1 → 2 → 3, thorns in an arc on
the fourth), first made as a swordswoman's with no sword. The same evening she found it no match for the water's ("ไม่ค่อย
ชอบ animation คอมโบพื้นฐานของน้ำแข็งเลยสู้ ท่าน้ำไม่ได้ อยากได้ ชุด เคลื่อนไหว สวยๆ แบบท่าน้ำ แต่ แตกต่าง"); asked which
way, she chose ballet, the ice's own (sharp lines, poses that stop dead, where the water flows round), and for the fourth
a turning leap that comes down low, her hand sweeping the thorns up ("กระโดดหมุนแล้วลงต่ำ"). What she throws and what
comes up are as they were (vfx-ice-combo.js, vfx-ice-eruption.js); only her body is new.

Every beat is a real dancer's, from the CMU Graphics Lab Motion Capture Database (subject 5, ballet: free for any use,
assets/animations/cmu/README.md), made a library clip by tools/cmu-to-vrma.py and laid on her here:

  ic_1  <- Ballet_Pique_Arabesque   a step forward onto her right foot and up into an arabesque, her left leg lifted
                                    behind her, her right hand out at what she casts at: one crystal leaves it
  ic_2  <- Ballet_Fan_Kick_Turn     a whole turn to her right as her right leg sweeps up high round her (a fan kick),
                                    her arms opening as she comes round: two crystals
  ic_3  <- Ballet_Pirouette         down into a plié, up onto her toes, a double pirouette (her right foot at her knee),
                                    and open, her hand thrown up: three crystals
  ic_4  <- Ballet_Tour_Jete         a kick and a turning leap toward what she casts at (a tour jeté), her legs split
                    + her own       in the air, down onto her right foot in an arabesque; then low into a lunge, her
                                    left foot behind her, her right hand swept round before her over the ground: the
                                    thorns come up under it; she rises out of it

What is made again, every frame (README, "The animation standard"; the magic combo's posing kit,
tools/make-magic-combo-anim.py, and the fire casts' kit, tools/make-fire-casts-anim.py, are used; Dance, below):

  - Her feet hold the ground. A capture of a turning dancer is jittery at the feet (markers spin; a foot it stands on
    sometimes reads bent up), and her legs are not the dancer's: when each foot holds the ground is given by hand
    (`contacts`, and `releve` where it is up on its ball), each holds where it came down, her body goes over it as the
    dancer's goes over its own (so nothing slides), her leg laid on it by two-bone IK; off the ground her foot is
    pointed down the line of her shin.
  - Her limbs are laid from where the dancer's joints are (its turns flip about a limb's own length now and then; its
    joints do not jump): two-bone IK, a knee or elbow bending the capture's way where it really bends, her own way where
    it reads near straight (a knee over her toes, turned out; an elbow back), never a knee bent backward. Her knees
    straighter than the dancer's, which read 25 degrees bent standing straight (KNEE), her hips as high as her legs
    then reach; her arms never straight out to her side nor locked (rounded).
  - Her turns end where she began, facing what she casts at: the dancer's are a little more or less (the double
    pirouette 728 degrees, the tour jeté 207), and the difference is laid in where she turns on a ball or is in the air
    (`turn`).
  - Her root goes the dancer's way over the ground (smoothed; in the leap further: `travel`): `path` (her left, ahead;
    hips heights, per frame) for the page to carry her along, the clip in place over it.
  - Pace. Each capture is played faster than it was danced (`rate`): the leap 1.6 times, so that the game's pull is on
    her (24.8 m/s² at 1.75 m: the dancer's 9.8 at 1.6² is 25); on the ground faster, crisp.
  - Her standing pose is the base: a beat begun from standing steps out of it, one begun as the one before may be cut
    (`cancel`) begins in the pose that one has then (blend_into: her knees and feet turned between the two as seen
    from her hips), and each left alone ends in it.
  - Her hands are a dancer's (soft, open); the one the ice leaves opens flat as it goes, and where the dancer's arm is
    out to her side as the ice leaves it is brought round to reach at what she casts at (`aim`). Her head stays on what
    she casts at, but not while her back is to it.

ICE_CASTS says, for each clip: how long it is (`dur`); when the ice leaves her hand (`hit`: as her hand goes through
the line to what she casts at); which hand (`hand`); when the next beat may begin (`cancel`) or, after the last, she may
act again (`again`); where her fingers are as it leaves (`at`: [her left, up, ahead] from her root, hips heights); her
root's way (`path`). ic_4 also: `sweep`: [s her hand's sweep begins, s it ends], `arc`: [degrees round her root her
hand is at those two moments: 0 ahead, + to her left], `reach`, `height` (hips heights), `thorns`: [s her hand is over
each end of the arc its thorns come up over], `thornsArc` (degrees), `beats` { sweep, thorns }; and where she stands
then (`land`: her root, from where she began, hips heights). Times are seconds at the pace the clip is made.

Usage (from the repo folder; needs numpy; nothing outside the repo is needed):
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
from vrma_pose import REPO, ry, slerp_m, two_bone, unit  # noqa: E402


def _tool(name, file):
    spec = importlib.util.spec_from_file_location(name, os.path.join(HERE, file))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


fc = _tool("fire_casts", "make-fire-casts-anim.py")      # the fire casts' kit (itself on the magic combo's)
mc, mj = fc.mc, fc.mj
sk, HH, FPS, SIDES = mc.sk, mc.HH, mc.FPS, mc.SIDES
Pose, blend, settle, ease = mc.Pose, mc.blend, mc.settle, mc.ease
IDLE = fc.IDLE                                           # her standing pose, her feet on the ground
GROUND = mc.GROUND
FINGERS = mc.FINGERS
CMU = os.path.join(REPO, "assets", "animations", "cmu")
THIGH = {s: float(np.linalg.norm(sk.offset[f"{s}LowerLeg"])) for s in SIDES}
SHIN = {s: float(np.linalg.norm(sk.offset[f"{s}Foot"])) for s in SIDES}
SOFT = 0.5               # her hands as she dances: 0 as they hang, 1 flat and spread
OPEN = 0.95              # the hand the ice leaves, as it leaves

# ---- the beats. src: the capture (assets/animations/cmu); s0, s1: its seconds she dances; rate: how much faster;
# contacts: {side: [(from, to)]} its seconds each foot holds the ground (read off the capture); releve: {side: [(from,
# to, radians)]} when a foot that holds it is up on its ball; turn: (from, to, degrees she faces at its end from where
# she began): the difference from the dancer's laid in between; travel: how much further she flies than the dancer;
# enter: s from the pose she is in into it; tail: s from the capture's end into her standing pose; hand: the hand the
# ice leaves; hit: (from, to) her seconds to find the moment it leaves, as her hand goes through the line ahead, or
# hit_at, that moment, with aim: (in from, in to, out from, out to) her seconds her arm is brought round to reach at
# what she casts at; cancel / again: her seconds (cancel no sooner than 0.07 s after the ice leaves)
B1 = dict(src="Ballet_Pique_Arabesque", s0=0.25, s1=1.25, rate=1.8,
          contacts={"left": [(0.25, 0.50), (1.10, 1.25)], "right": [(0.36, 1.25)]}, releve={"right": [(0.42, 1.02, 0.7)]},
          turn=(0.28, 0.75, 10.0), tail=0.30, enter=0.13, hand="right", aim=(0.10, 0.24, 0.40, 0.54), hit_at=0.30,
          cancel=0.37)
B2 = dict(src="Ballet_Fan_Kick_Turn", s0=0.05, s1=1.65, rate=2.0,
          contacts={"left": [(0.05, 1.65)], "right": [(0.05, 0.41), (1.35, 1.65)]}, releve={"left": [(0.45, 1.30, 0.65)]},
          turn=(0.40, 1.45, -360.0), tail=0.28, enter=0.18, hand="right", hit=(0.50, 0.77), cancel=0.67)
B3 = dict(src="Ballet_Pirouette", s0=0.15, s1=2.32, rate=1.9,
          contacts={"left": [(0.25, 2.10)], "right": [(0.15, 0.52)]}, releve={"left": [(0.58, 1.65, 0.75)]},
          turn=(0.60, 1.60, -720.0), tail=0.32, enter=0.14, hand="right", hit=(0.86, 1.10), cancel=1.0)
B4 = dict(src="Ballet_Tour_Jete", s0=0.36, s1=1.40, rate=1.6,
          contacts={"left": [(0.36, 0.79)], "right": [(0.36, 0.46), (1.25, 1.40)]},
          releve={"left": [(0.62, 0.80, 0.7)], "right": [(1.25, 1.32, 0.4)]},
          turn=(0.78, 1.25, 360.0), travel=2.2, enter=0.12, hand="right")
# the fourth's own end (her seconds after the capture's last): down into the lunge, the sweep, held, up
LUNGE = dict(down=0.14, sweep=(0.14, 0.30), hold=0.52, up=0.98, again=0.50)
L_DEPTH = 0.26           # m her hips go down from standing in the lunge
L_BACK = 0.72            # m behind her right foot her left comes down
L_SIDE = 0.20            # m to her left of it
L_OVER = 0.22            # m behind her right foot her hips are
L_LEAN = 30.0            # degrees she leans in over it
# her arms in the lunge, laid in the world (her left, up, ahead): upper arm, forearm, wrist degrees. Her right hand
# coiled low to her left by her knee, swept out low to her right over the ground; her left up and behind her (a line
# through her from hand to hand)
SWEEP_FROM = ((0.30, -0.80, 0.52), (0.62, -0.70, 0.36), 12.0)
SWEEP_TO = ((-0.66, -0.62, 0.42), (-0.78, -0.55, 0.30), 12.0)
ARM_UP = ((0.55, 0.66, -0.52), (0.42, 0.80, -0.42), 0.0)
TURNOUT = 30.0           # degrees a dancer's knee is turned out from her hips' facing, where the capture says nothing better
THORNS = 100.0           # degrees each side of straight ahead the thorns come up over (vfx-gym.html raises them in turn)


# ---------------------------------------------------------------- small helpers

def smoothstep(u):
    u = min(1.0, max(0.0, u))
    return u * u * (3 - 2 * u)


def lowpass(x, rate, secs):
    """A centred moving average (secs wide), its ends held."""
    x = np.asarray(x, float)
    n = max(1, int(round(secs * rate)) | 1)
    if n <= 1:
        return x.copy()
    k = np.ones(n) / n
    pad = n // 2
    xp = np.concatenate([np.repeat(x[:1], pad, axis=0), x, np.repeat(x[-1:], pad, axis=0)], axis=0)
    if x.ndim == 1:
        return np.convolve(xp, k, mode="valid")
    return np.stack([np.convolve(xp[:, i], k, mode="valid") for i in range(x.shape[1])], axis=1)


def yaw_deg(R):
    f = R @ np.array([0.0, 0.0, 1.0])
    return math.degrees(math.atan2(f[0], f[2]))


def bearing(v):
    """Degrees round her root a place is: 0 ahead, + to her left."""
    return math.degrees(math.atan2(v[0], v[2]))


def hh(v):
    return [round(float(x) / HH, 4) for x in v]


# ---------------------------------------------------------------- a dancer laid on her

class Dance:
    """A stretch of a capture laid on her, in the frame of where she began (facing +Z, her root under her hips).

    contacts: {side: [(s_a, s_b), ...]} when each foot holds the ground. A foot holds where it came down; her body goes
      over it as the capture's goes over its own foot; off the ground she goes on as the capture does.
    releve: {side: [(s_a, s_b, radians)]} when a foot that holds the ground is up on its ball, and how far (the
      capture's feet are not to be trusted: its toe markers wander, a foot it stands on is sometimes bent up).
    turn: (s_a, s_b, degrees): she faces `degrees` (from where she began) at the stretch's end; the difference from the
      capture's turn is laid in smoothly from s_a to s_b.
    travel: how much further than the capture she goes while no foot holds the ground (her leap's way).

    Her arms and legs are laid again from where the capture's joints are (a capture's turns flip about a limb's own
    length now and then, its solver's doing, though its joints do not jump): each limb by two-bone IK, its elbow or knee
    bending the way the capture's does (kept steady through time). Her knees are straighter than the capture's (its
    subject's knees read 25 degrees bent as she stands: KNEE), and her hips follow: as high as her legs on the ground
    reach at that bend, never higher than they can.
    """

    def __init__(self, name, s0, s1, contacts, releve=None, turn=None, travel=1.0, rate=240):
        self.name, self.s0, self.s1, self.rate = name, s0, s1, rate
        clip = mj.Clip(os.path.join(CMU, f"{name}.vrma"))
        ss = np.arange(s0, s1 + 1e-9, 1.0 / rate)
        self.ss, n = ss, len(ss)
        raw = [clip.at(s) for s in ss]
        psi = np.degrees(np.unwrap(np.radians([yaw_deg(L["hips"]) for L, _ in raw])))
        psi = psi - psi[0]
        corr = np.zeros(n)
        self.turned = 0.0
        if turn:
            a, b, want = turn
            self.turned = want - float(psi[-1])
            corr = self.turned * np.array([smoothstep((s - a) / (b - a)) for s in ss])
        self.psi = psi + corr                              # her facing through it (degrees, from where she began)
        N = ry(-math.radians(yaw_deg(raw[0][0]["hips"])))
        h0 = np.array(raw[0][1], float)
        Ls, Hc = [], []
        for (L, h), c in zip(raw, corr):
            L = dict(L)
            L["hips"] = ry(math.radians(c)) @ N @ L["hips"]
            d = N @ (np.array(h, float) - h0)
            Ls.append(L)
            Hc.append(np.array([d[0], h[1], d[2]]))
        Hc = np.array(Hc)
        # the capture's joints on her skeleton: where its knees and elbows bend to, how far, its feet
        ball = {s: np.zeros((n, 3)) for s in SIDES}
        yaw = {s: np.zeros(n) for s in SIDES}
        bend = {f"{s}{k}": np.zeros((n, 3)) for s in SIDES for k in ("Leg", "Arm")}
        beta = {f"{s}{k}": np.zeros(n) for s in SIDES for k in ("Leg", "Arm")}
        for i in range(n):
            R, P = mj.fk(Ls[i], Hc[i])
            for s in SIDES:
                ball[s][i] = P[f"{s}Toes"]
                v = P[f"{s}Toes"] - P[f"{s}Foot"]
                fh = yaw_deg(R["hips"])
                if math.hypot(v[0], v[2]) > 0.5 * float(np.linalg.norm(v)):
                    rel = (math.degrees(math.atan2(v[0], v[2])) - fh + 180.0) % 360.0 - 180.0
                    yaw[s][i] = fh + max(-80.0, min(80.0, rel))
                else:
                    yaw[s][i] = np.nan
                for k, (j0, j1, j2) in (("Leg", ("UpperLeg", "LowerLeg", "Foot")), ("Arm", ("UpperArm", "LowerArm", "Hand"))):
                    a_, b_, c_ = P[s + j0], P[s + j1], P[s + j2]
                    u = unit(c_ - a_)
                    bend[s + k][i] = (b_ - a_) - u * float(np.dot(b_ - a_, u))
                    beta[s + k][i] = math.degrees(math.acos(max(-1.0, min(1.0, float(np.dot(unit(b_ - a_), unit(c_ - b_)))))))
        # where each knee and elbow bends to: the capture's way where it really bends (a passé, a plié, an arm held
        # round); where it reads near straight (its knees read 25 degrees bent as its subject stands, and there the
        # way they bend swings round from frame to frame) her own: a knee over her toes, turned out; an elbow back
        poles = {k: np.zeros((n, 3)) for k in bend}
        for i in range(n):
            R, P = mj.fk(Ls[i], Hc[i])
            for s in SIDES:
                sg = 1.0 if s == "left" else -1.0
                for k, j0, j2, Rb, rest, face, lo, hi in (
                        ("Leg", "UpperLeg", "Foot", R["hips"], np.array([0.0, -1.0, 0.0]),
                         np.array([sg * math.sin(math.radians(TURNOUT)), 0.0, math.cos(math.radians(TURNOUT))]), 40.0, 60.0),
                        ("Arm", "UpperArm", "Hand", R["upperChest"], np.array([sg, 0.0, 0.0]),
                         unit(np.array([0.0, -0.35, -0.94])), 18.0, 38.0)):
                    u = unit(P[s + j2] - P[s + j0])
                    o = Rb @ mj.shortest(rest, Rb.T @ u) @ face          # swung there from how it hangs: no twist of its own
                    o = unit(o - u * float(np.dot(o, u)))
                    c = bend[s + k][i]
                    wc = smoothstep((beta[s + k][i] - lo) / (hi - lo)) if np.linalg.norm(c) > 0.02 else 0.0
                    if wc > 0:                                  # (never a knee bent backward, nor an elbow forward: a
                        wc *= smoothstep((float(np.dot(unit(c), o)) - 0.0) / 0.5)   # capture's sway-back is not hers)
                    poles[s + k][i] = vslerp(o, unit(c), wc) if wc > 0 else o
        for key, v in poles.items():
            v[:] = np.array([unit(x) for x in lowpass(v, rate, 0.10)])
        bend = poles
        self.bend, self.beta = bend, {k: lowpass(v, rate, 0.05) for k, v in beta.items()}
        fh = np.array([yaw_deg(L["hips"]) for L in Ls])
        fh = np.degrees(np.unwrap(np.radians(fh)))
        self.foot_yaw = {}
        for s in SIDES:                                     # (where its foot stood on end: the way it last pointed)
            y = yaw[s]
            ok = ~np.isnan(y)
            y[~ok] = np.interp(np.flatnonzero(~ok), np.flatnonzero(ok), y[ok]) if ok.any() else 0.0
            rel = (np.degrees(np.unwrap(np.radians(y))) - fh + 180.0) % 360.0 - 180.0
            out = lowpass(fh + rel, rate, 0.12)
            # each time a foot holds the ground it points one way, or, where she turns on it, turns with her
            for a, b in contacts.get(s, []):
                idx = np.flatnonzero((ss > a - 0.14) & (ss < b + 0.14))
                if not len(idx):
                    continue
                r = float(np.median(rel[idx]))
                if np.ptp(fh[idx]) > 60.0:
                    out[idx] = fh[idx] + r
                else:
                    out[idx] = float(np.median(fh[idx])) + r
            self.foot_yaw[s] = out
        # how far her body is over each foot (smoothed a little: a marker's jitter is not hers)
        over = {s: lowpass(Hc[:, [0, 2]] - ball[s][:, [0, 2]], rate, 0.06) for s in SIDES}
        ramp = 0.04
        w = {s: np.zeros(n) for s in SIDES}
        which = {s: -np.ones(n, int) for s in SIDES}
        for s in SIDES:
            for k, (a, b) in enumerate(contacts.get(s, [])):
                for i, x in enumerate(ss):
                    u = min(smoothstep((x - a + ramp) / ramp), smoothstep((b + ramp - x) / ramp))
                    if u > w[s][i]:
                        w[s][i], which[s][i] = u, k
        # how her foot is turned goes over more slowly than where it is held: it meets the ground before it holds it
        self.wf = {s: np.zeros(n) for s in SIDES}
        for s in SIDES:
            for a, b in contacts.get(s, []):
                for i, x in enumerate(ss):
                    self.wf[s][i] = max(self.wf[s][i], min(smoothstep((x - a + 0.13) / 0.13), smoothstep((b + 0.13 - x) / 0.13)))
        self.tip = {s: np.zeros(n) for s in SIDES}
        for s in SIDES:
            for a, b, rad in (releve or {}).get(s, []):
                for i, x in enumerate(ss):
                    u = min(smoothstep((x - a + 0.12) / 0.12), smoothstep((b + 0.12 - x) / 0.12))
                    self.tip[s][i] = max(self.tip[s][i], rad * u)
        # her hips over the ground: each foot holding where it came down, her body over it as the capture's is
        H = np.zeros((n, 2))
        spot = {s: {} for s in SIDES}
        for i in range(n):
            air = all(w[q][i] <= 0 for q in SIDES)
            free = H[i - 1] + (travel if air else 1.0) * (Hc[i, [0, 2]] - Hc[i - 1, [0, 2]]) if i else Hc[0, [0, 2]].copy()
            W, acc = 0.0, np.zeros(2)
            for s in SIDES:
                if w[s][i] > 0:
                    k = which[s][i]
                    if k not in spot[s]:                      # (it comes down where her body puts it now)
                        spot[s][k] = free - over[s][i]
                    acc += w[s][i] * (spot[s][k] + over[s][i])
                    W += w[s][i]
            H[i] = free if W <= 0 else free * (1 - min(1.0, W)) + (acc / W) * min(1.0, W)
        self.spots = spot
        self.H = np.column_stack([H[:, 0], Hc[:, 1], H[:, 1]])
        self.path = lowpass(H, rate, 0.30)
        self.path -= self.path[0]
        self.Ls, self.w, self.which = Ls, w, which
        # the balls of her feet on the ground where her standing pose has them: the capture's lowest is its floor
        low = np.minimum(ball["left"][:, 1], ball["right"][:, 1])
        self.lift = GROUND - float(np.percentile(low, 4))
        # her hips' height: as high as her legs on the ground reach at her own bend (KNEE), never higher than they can;
        # off the ground, as the capture goes between
        want, most = np.full(n, np.nan), np.full(n, np.inf)
        for i in range(n):
            R, P = mj.fk(Ls[i], np.array([self.H[i][0], self.H[i][1] + self.lift, self.H[i][2]]))
            for s in SIDES:
                if w[s][i] < 0.5:
                    continue
                A = self._spot(i, s) - self._planted(i, s) @ sk.offset[f"{s}Toes"]
                dx, dy, dz = P[f"{s}UpperLeg"] - A
                a_, b_ = THIGH[s], SHIN[s]
                for target, store in ((KNEE(self.beta[s + "Leg"][i]), want), (2.0, most)):
                    D = math.sqrt(a_ * a_ + b_ * b_ + 2 * a_ * b_ * math.cos(math.radians(target)))
                    r = math.sqrt(max(0.0, D * D - dx * dx - dz * dz)) - dy
                    store[i] = r if np.isnan(store[i]) else min(store[i], r)
        known = ~np.isnan(want)
        if known.any():
            want = np.interp(np.arange(n), np.flatnonzero(known), want[known])
        else:
            want = np.zeros(n)
        up = lowpass(want, rate, 0.12)
        cap = np.where(np.isinf(most), np.inf, most)
        for _ in range(4):                                  # (never higher than her legs reach: smoothly under that)
            up = np.minimum(up, cap)
            up = lowpass(up, rate, 0.06)
        self.up = np.minimum(up, cap)

    def _spot(self, i, s):
        k = self.which[s][i]
        if k < 0:
            return None
        sp = self.spots[s][k]
        return np.array([sp[0], GROUND, sp[1]])

    def _planted(self, i, s):
        """The foot that holds the ground: pointing the way the capture's does, up on its ball as `releve` says."""
        return mc.foot_turned(s, float(self.foot_yaw[s][i]), float(self.tip[s][i]))

    def _iu(self, s):
        f = (s - self.s0) * self.rate
        i = min(len(self.ss) - 2, max(0, int(f)))
        return i, min(1.0, max(0.0, f - i))

    def root(self, s):
        """Her root's place (her left, ahead; m) at the capture's time s."""
        i, u = self._iu(s)
        return self.path[i] * (1 - u) + self.path[i + 1] * u

    def at(self, s):
        """Her pose at the capture's time s, in place over her root."""
        i, u = self._iu(s)
        L = {b: slerp_m(self.Ls[i][b], self.Ls[i + 1][b], u) for b in sk.node}
        H = self.H[i] * (1 - u) + self.H[i + 1] * u
        rt = self.root(s)
        hips = np.array([H[0] - rt[0], H[1] + self.lift + self.up[i] * (1 - u) + self.up[i + 1] * u, H[2] - rt[1]])
        R, P = mj.fk(L, hips)
        lerp = lambda key, arr: unit(arr[key][i] * (1 - u) + arr[key][i + 1] * u)
        # her arms: from her shoulder to where the capture's wrist is, her elbow where its bends to; a dancer's soft hand
        for sd in SIDES:
            ua, la, hd = f"{sd}UpperArm", f"{sd}LowerArm", f"{sd}Hand"
            a_, b_ = float(np.linalg.norm(sk.offset[la])), float(np.linalg.norm(sk.offset[hd]))
            wrist = rounded(R["upperChest"], P[ua], P[hd], sd, a_, b_)
            elbow, axis = two_bone(P[ua], wrist, a_, b_, lerp(sd + "Arm", self.bend))
            R[ua] = limb(unit(elbow - P[ua]), axis, la, ARM_AXIS[sd])
            P[la] = P[ua] + R[ua] @ sk.offset[la]
            R[la] = limb(unit(wrist - P[la]) if np.linalg.norm(wrist - P[la]) > 1e-6 else unit(elbow - P[ua]), axis, hd, ARM_AXIS[sd])
            R[hd] = R[la] @ HAND[sd]
        # her legs
        for sd in SIDES:
            w = self.w[sd][i] * (1 - u) + self.w[sd][i + 1] * u
            ul, ll, ft, to = f"{sd}UpperLeg", f"{sd}LowerLeg", f"{sd}Foot", f"{sd}Toes"
            a_, b_ = THIGH[sd], SHIN[sd]
            pole = lerp(sd + "Leg", self.bend)
            # off the ground: along the capture's line from her hip to its ankle, at her own bend, her foot pointed
            bt = KNEE(self.beta[sd + "Leg"][i] * (1 - u) + self.beta[sd + "Leg"][i + 1] * u)
            D = math.sqrt(a_ * a_ + b_ * b_ + 2 * a_ * b_ * math.cos(math.radians(bt)))
            ank = P[ul] + unit(P[ft] - P[ul]) * D
            for _ in range(2):
                knee, axis = two_bone(P[ul], ank, a_, b_, pole)
                Rs = mj.hinge(ll, ft, unit(ank - knee), axis)
                Rf = Rs @ POINT
                ball = ank + Rf @ sk.offset[to]
                tip = ball + (Rf @ TOE_LINE) * TOE_LEN
                lift_by = max(0.0, GROUND - ball[1], GROUND - 0.02 - tip[1])
                if lift_by <= 1e-5:
                    break
                ank = ank + np.array([0.0, lift_by, 0.0])
            wf = self.wf[sd][i] * (1 - u) + self.wf[sd][i + 1] * u
            Rp = slerp_m(self._planted(i, sd), self._planted(i + 1, sd), u)
            if w <= 1e-3:
                R[ul] = mj.hinge(ul, ll, unit(knee - P[ul]), axis)
                P[ll] = P[ul] + R[ul] @ sk.offset[ll]
                R[ll] = mj.hinge(ll, ft, unit(ank - P[ll]) if np.linalg.norm(ank - P[ll]) > 1e-6 else unit(knee - P[ul]), axis)
                P[ft] = P[ll] + R[ll] @ sk.offset[ft]
                R[ft] = slerp_m(R[ll] @ POINT, Rp, wf)
                P[to] = P[ft] + R[ft] @ sk.offset[to]
                R[to] = R[ft] @ (mj.IDLE_R[ft].T @ mj.IDLE_R[to])
                continue
            # on the ground (or coming down onto it, or leaving it): from where the leg in the air would put the ball of
            # her foot (her foot turned as it is now) to where it holds the ground
            Rf = slerp_m(Rf, Rp, wf)
            k = self.which[sd][i] if self.which[sd][i] >= 0 else self.which[sd][i + 1]
            sp = self.spots[sd][k]
            ball = ank + Rf @ sk.offset[to]
            ball[1] = max(ball[1], GROUND)
            tgt = ball * (1 - w) + np.array([sp[0] - rt[0], GROUND, sp[1] - rt[1]]) * w
            mj.lay_leg(R, P, sd, Rf, tgt, pole)
        return Pose(mj.locals_from(R), hips)


def rounded(Rc, shoulder, wrist, side, a, b):
    """A dancer's arm is never straight out to her side: held out to the side, it comes a little forward and down
    (ARM_ROUND), and no arm is ever locked straight (ELBOW). -> where her wrist goes."""
    v = Rc.T @ (wrist - shoulder)                        # (in her chest's frame)
    n = float(np.linalg.norm(v))
    if n < 1e-6:
        return wrist
    sg = 1.0 if side == "left" else -1.0
    k = smoothstep((sg * v[0] / n - 0.62) / 0.3) * smoothstep((0.55 - abs(v[1]) / n) / 0.3)
    fwd, down = math.radians(ARM_ROUND[0] * k), math.radians(ARM_ROUND[1] * k)
    v = ry(-sg * fwd) @ v
    c, s_ = math.cos(-sg * down), math.sin(-sg * down)
    v = np.array([[c, -s_, 0.0], [s_, c, 0.0], [0.0, 0.0, 1.0]]) @ v
    most = math.sqrt(a * a + b * b + 2 * a * b * math.cos(math.radians(ELBOW)))
    v = v * min(1.0, most / float(np.linalg.norm(v)))
    return shoulder + Rc @ v


ARM_ROUND = (20.0, 12.0)   # degrees an arm held out to her side comes forward and down
ELBOW = 22.0               # degrees her elbow is bent at the least


def KNEE(b):
    """Her knee's bend (degrees) for the capture's: its subject reads 22 to 30 degrees bent standing straight, so under
    22 she is near straight (4), and from there it comes back to the capture's own (a passé's, a plié's)."""
    if b <= 22.0:
        return 4.0
    k = 0.4 + 0.6 * smoothstep((b - 22.0) / 40.0)
    return 4.0 + (b - 22.0) * k


def limb(d, axis, child, axis0):
    """A limb's bone pointing along d, bending about axis (its rest: along its child's offset, bending about axis0)."""
    return frame(d, axis) @ frame(unit(sk.offset[child]), axis0).T


def frame(d, n):
    n = unit(n - d * float(np.dot(n, d)))
    return np.column_stack([d, n, np.cross(d, n)])


# an elbow bends with the forearm coming forward: its axis at rest (her left: down, her right: up)
ARM_AXIS = {"left": np.array([0.0, -1.0, 0.0]), "right": np.array([0.0, 1.0, 0.0])}
HAND = {s: slerp_m(np.eye(3), sk.first.get(f"{s}Hand", np.eye(3)), 0.6) for s in SIDES}


# her foot pointed (off the ground): its ball down the line of her shin, 14 degrees forward of it; her toes' line then
_V_REST = unit(sk.offset["leftToes"])
_V_POINT = unit(np.array([0.0, -math.cos(math.radians(14.0)), math.sin(math.radians(14.0))]))
POINT = mj.shortest(_V_REST, _V_POINT)
TOE_LINE = unit(np.array([0.0, -0.25, 1.0]))     # (in her foot's frame: her toes run on a little down from its ball)
TOE_LEN = 0.045


# ---------------------------------------------------------------- her hands, her aim

def hands(p, right, left):
    """Her fingers: SOFT as she dances, opened toward OPEN by the amount given (the hand the ice leaves)."""
    L = dict(p.L)
    for b in FINGERS:
        k = right if b.startswith("right") else left
        L[b] = slerp_m(mj.IDLE_L[b], np.eye(3), SOFT + (OPEN - SOFT) * min(1.0, max(0.0, k)))
    return Pose(L, p.hips, p.feet)


def facing_ahead(p):
    """Her head kept on what she casts at (the magic combo's look), fully while she faces within 60 degrees of it, not
    at all past 100: turning, a dancer's head comes round as the capture's does."""
    R, _ = mj.fk(p.L, p.hips)
    k = smoothstep((100.0 - abs(yaw_deg(R["hips"]))) / 40.0)
    if k <= 0.0:
        return p
    q = mc.look_ahead(p)
    if k >= 1.0:
        return q
    return Pose({b: slerp_m(p.L[b], q.L[b], k) if b in ("neck", "head") else p.L[b] for b in p.L}, p.hips, p.feet)


def vslerp(a, b, w):
    """From direction a to direction b, w of the way round (never through nothing, as an average of the two can)."""
    a, b = unit(a), unit(b)
    d = max(-1.0, min(1.0, float(np.dot(a, b))))
    if d > 0.9995:
        return unit(a * (1 - w) + b * w)
    if d < -0.999:
        axis = unit(np.cross(a, np.array([0.0, 1.0, 0.0]))) if abs(a[1]) < 0.9 else unit(np.cross(a, np.array([1.0, 0.0, 0.0])))
        return mj.shortest(a, axis) @ a if w == 0.5 else unit(math.cos(math.pi * w) * a + math.sin(math.pi * w) * axis)
    th = math.acos(d)
    return unit((math.sin((1 - w) * th) * a + math.sin(w * th) * b) / math.sin(th))


def blend_into(a, b, w):
    """From pose a to pose b, w of the way: her bones the shorter way round, her hips between, each foot from where it
    is to where it will be (lifted on its way if that is a step, or if it leaves the ground or comes down on it), laid
    on by IK with its knee turned from the way it bends in a to the way it bends in b (never averaged through nothing:
    a knee swung through is what that does)."""
    if w <= 0:
        return a
    if w >= 1:
        return b
    La, _ = settle(a)
    Lb, _ = settle(b)
    L = {k: slerp_m(La[k], Lb[k], w) for k in La}
    fa, fb = mc.feet_of(Pose(La, a.hips)), mc.feet_of(Pose(Lb, b.hips))
    Rwa, _ = mj.fk(La, a.hips)
    Rwb, _ = mj.fk(Lb, b.hips)
    feet = {}
    for s_ in SIDES:
        (ta, Ra_, _), (tb, Rb_, _) = fa[s_], fb[s_]
        z = np.array([0.0, 0.0, 1.0])                    # (where each kneecap faces: as each pose was laid, from her hips)
        pa, pb = Rwa["hips"].T @ Rwa[f"{s_}UpperLeg"] @ z, Rwb["hips"].T @ Rwb[f"{s_}UpperLeg"] @ z
        toe = ta * (1 - w) + tb * w
        far = math.hypot(tb[0] - ta[0], tb[2] - ta[2])
        if far > 0.03 and min(ta[1], tb[1]) < GROUND + 0.03:
            toe[1] += min(0.08, 0.05 + 0.3 * far) * math.sin(math.pi * w)
        Rf = L["hips"] @ slerp_m(Rwa["hips"].T @ Ra_, Rwb["hips"].T @ Rb_, w)      # (her foot turned as from her hips)
        feet[s_] = (toe, Rf, L["hips"] @ vslerp(pa, pb, w))
    return Pose(L, a.hips * (1 - w) + b.hips * w, feet)


class Carried:
    """Key poses at times, her body carried from each to the next as the fire casts' are (her back first, her arms and
    legs a little after it, her hands and feet last, a little past and back: tools/make-fire-casts-anim.py, LAG), her
    hips and feet as blend_into takes them. keys: [(t, Pose)]."""

    def __init__(self, keys, a=0.08):
        self.keys, self.a = keys, a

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
        base = blend_into(self.keys[i][1], self.keys[i + 1][1], ease(u))
        L = dict(base.L)
        for b in sk.node:
            if b.endswith(("UpperLeg", "LowerLeg", "Foot", "Toes")):
                continue                                  # (her legs: on her feet, as blend_into lays them)
            j, v = self._seg(t - fc.LAG[b])
            La, Lc = settle(self.keys[j][1])[0], settle(self.keys[j + 1][1])[0]
            L[b] = slerp_m(La[b], Lc[b], fc.overshoot(v, self.a))
        return Pose(L, base.hips, base.feet)


def aim(p, side, w):
    """Her arm turned about her shoulder (w of the way) so that her hand reaches out ahead of her (the way her root
    faces: at what she casts at), as high as it was: the dancer's arm may be out to her side there."""
    if w <= 1e-4:
        return p
    L, h = settle(p)
    R, P = mj.fk(L, h)
    ua = f"{side}UpperArm"
    v = P[f"{side}Hand"] - P[ua]
    want = np.array([0.0, v[1], math.hypot(v[0], v[2])])
    turn = slerp_m(np.eye(3), mj.shortest(unit(v), unit(want)), min(1.0, w))
    L = dict(L)
    L[ua] = R[sk.parent[ua]].T @ turn @ R[ua]
    return Pose(L, h, None)


def world(p):
    L, h = settle(p)
    return mj.fk(L, h)


def fingers_at(p, side="right"):
    """Where the tips of her hand's fingers are (m, her root's frame): what the ice leaves from."""
    R, P = world(p)
    hand, mid = P[f"{side}Hand"], P[f"{side}MiddleProximal"]
    return hand + (mid - hand) * 2.1


def through(pose, a, b, side="right"):
    """The moment (s), between a and b, her hand is nearest the line ahead of her shoulder (most straight out at what
    she casts at)."""
    best, at = 1e9, a
    for i in range(int((b - a) * 300) + 1):
        t = a + i / 300
        R, P = world(pose(t))
        v = P[f"{side}Hand"] - P[f"{side}UpperArm"]
        d = abs(bearing(v)) + 40.0 * max(0.0, 0.25 - math.hypot(v[0], v[2])) / 0.25     # (an arm not out counts less)
        if d < best:
            best, at = d, t
    return round(at, 3)


# ---------------------------------------------------------------- the beats

def beat(m, before):
    """A beat's pose at its own time t: from `before` (the pose she is in) into the dancer at the beat's pace, her hands
    and head as above, and out into her standing pose. -> (pose(t), the dancer, her time the capture ends)"""
    d = Dance(m["src"], m["s0"], m["s1"], m["contacts"], releve=m.get("releve"), turn=m.get("turn"), travel=m.get("travel", 1.0))
    T = (m["s1"] - m["s0"]) / m["rate"]
    cap = lambda t: m["s0"] + min(T, max(0.0, t)) * m["rate"]
    hit = m.get("hit_t")

    def pose(t):
        p = d.at(cap(t))
        k = 0.0
        if hit:
            k = ease((t - (hit - 0.12)) / 0.1) * (1 - ease((t - (hit + 0.12)) / 0.16))
        p = hands(p, k if m["hand"] == "right" else 0.0, k if m["hand"] == "left" else 0.0)
        if "aim" in m:
            a0, a1, a2, a3 = m["aim"]
            p = aim(p, m["hand"], ease((t - a0) / (a1 - a0)) * (1 - ease((t - a2) / (a3 - a2))))
        p = facing_ahead(p)
        p = blend_into(before, p, ease(t / m["enter"]))
        if "tail" in m:
            p = blend_into(p, IDLE, ease((t - T) / m["tail"]))
        return p
    return pose, d, T, cap


def measured(name, frames, side="right", path=None):
    """What the tool prints: a foot on the ground between two frames (in the world: her root goes its way), her fastest
    hand against her hips, the most a bone turns in a frame, her hips at the lowest and highest."""
    slide, fast, turn, prev, prevL, most = 0.0, 0.0, 0.0, None, None, ""
    for f, (L, h) in enumerate(frames):
        R, P = mj.fk(L, h)
        if path:
            off = np.array([path[2 * f] * HH, 0.0, path[2 * f + 1] * HH])
            P = {b: v + off for b, v in P.items()}
        if prev is not None:
            for s_ in SIDES:
                a_, b_ = prev[f"{s_}Toes"], P[f"{s_}Toes"]
                if max(a_[1], b_[1]) < GROUND + 0.004:
                    slide = max(slide, math.hypot(b_[0] - a_[0], b_[2] - a_[2]))
            v = (P[f"{side}Hand"] - P["hips"]) - (prev[f"{side}Hand"] - prev["hips"])
            fast = max(fast, float(np.linalg.norm(v)) * FPS)
            for b_ in sk.node:
                if any(f_ in b_ for f_ in ("Thumb", "Index", "Middle", "Ring", "Little")):
                    continue
                c = (np.trace(prevL[b_].T @ L[b_]) - 1) / 2
                d_ = math.degrees(math.acos(max(-1.0, min(1.0, c))))
                if d_ > turn:
                    turn, most = d_, b_
        prev, prevL = P, L
    ys = [h[1] for _, h in frames]
    print(f"{name}: {(len(frames) - 1) / FPS:.2f} s; hips {min(ys):.3f} to {max(ys):.3f} (standing {mj.IDLE_HIPS[1]:.3f}); a foot "
          f"on the ground goes {slide * 1000:.1f} mm in a frame at most; her {side} hand against her hips {fast:.1f} m/s at "
          f"most; no bone turns more than {turn:.0f} degrees in a frame ({most})")


def path_of(root, dur):
    """Her root's way per frame, hips heights: [x0, z0, x1, z1, ...]."""
    out = []
    for i in range(int(round(dur * FPS)) + 1):
        rt = root(i / FPS)
        out += [round(float(rt[0]) / HH, 4), round(float(rt[1]) / HH, 4)]
    return out


def build():
    clips, marks, notes = {}, {}, []

    def done(name, m, pose, dur, root, extra=None):
        frames = mc.frames_of(pose, dur)
        clips[name] = frames
        mk = {"dur": round(dur, 4), "hand": "R" if m["hand"] == "right" else "L", "hit": m["hit_t"]}
        for k in ("cancel", "again"):
            if k in m:
                mk[k] = m[k]
        mk["path"] = path_of(root, dur)
        if extra:
            mk.update(extra)
        marks[name] = mk
        notes.append(f"//   {name:<5} {dur:.2f} s: the ice leaves her {m['hand']} hand at {m['hit_t']:.2f} s"
                     + (f", the next beat from {m['cancel']:.2f} s" if "cancel" in m else "")
                     + (f", she may act again from {m['again']:.2f} s" if "again" in m else "")
                     + f"; her root goes {math.hypot(mk['path'][-2], mk['path'][-1]) * HH:.2f} m")
        measured(name, frames, m["hand"], mk["path"])
        return frames

    before = IDLE
    for name, m in (("ic_1", B1), ("ic_2", B2), ("ic_3", B3)):
        m = dict(m)
        pose, d, T, cap = beat(m, before)
        m["hit_t"] = m["hit_at"] if "hit_at" in m else through(pose, *m["hit"], side=m["hand"])
        m["cancel"] = round(max(m["cancel"], m["hit_t"] + 0.07), 3)        # (her ice is away before the next may begin)
        pose, d, T, cap = beat(m, before)
        dur = T + m["tail"]
        root = lambda t, d=d, cap=cap: d.root(cap(t))
        done(name, m, pose, dur, root, extra={"at": hh(fingers_at(pose(m["hit_t"]), m["hand"]))})
        print(f"   ({m['src']} {m['s0']}-{m['s1']} s at {m['rate']}x: {T:.2f} s; turned {d.turned:+.0f} degrees more than the "
              f"dancer; her hips {float(d.up.min()) * 1000:+.0f} to {float(d.up.max()) * 1000:+.0f} mm from the dancer's)")
        # the next begins in the pose this one has as it may be cut (over where her root is then: the page has her there)
        before = pose(m["cancel"])
    # ---- 4: the tour jeté (the capture, to her landing on her right foot in an arabesque); then her own: down into the
    # lunge, her left foot coming down behind her and her right hand coiled low to her left, swept round before her to
    # her right over the ground (the thorns come up under it), held, and up into her standing pose
    m = dict(B4)
    m["hit_t"] = None
    dance, d, T, cap = beat(m, before)
    land = dance(T)
    Rl, Pl = world(land)
    rb = Pl["rightToes"]
    right = (np.array([rb[0], GROUND, rb[2]]), mc.foot_turned("right", -18.0, 0.0), None)
    left = (np.array([rb[0] + L_SIDE, GROUND, rb[2] - L_BACK]), mc.foot_turned("left", 28.0, 0.55), None)
    low = np.array([rb[0] + 0.09, IDLE.hips[1] - L_DEPTH, rb[2] - L_OVER])

    def lunge(arm_r, arm_l, tw, lean_deg, down=0.0, open_r=1.0):
        L = dict(IDLE.L)
        p = Pose(L, low - np.array([0.0, down, 0.0]), {"right": right, "left": left})
        p = mc.lean(fc.twist(p, tw), lean_deg * 0.7)             # (her hips most of it, her back the rest: no plank)
        L = dict(p.L)
        across = np.array([1.0, 0.0, 0.0])
        for b_, part in (("spine", 0.18), ("chest", 0.12)):
            L[b_] = L[b_] @ mc.about(across, math.radians(lean_deg * part))
        for side, arm in (("right", arm_r), ("left", arm_l)):
            fc.arm_to(L, p.hips, side, *arm)
        p = Pose(L, p.hips, p.feet)
        return mc.look_ahead(hands(p, open_r, 0.75))
    coil = lunge(SWEEP_FROM, ARM_UP, 22.0, L_LEAN, open_r=0.6)
    swept = lunge(SWEEP_TO, ARM_UP, -16.0, L_LEAN + 4.0)
    held = lunge(SWEEP_TO, ARM_UP, -19.0, L_LEAN + 5.0, down=0.012)
    t1, t2, t3 = T + LUNGE["down"], T + LUNGE["sweep"][1], T + LUNGE["hold"]
    keys = Carried([(T, land), (t1, coil), (t2, swept), (t3, held)])
    t_up = T + LUNGE["up"]

    def pose4(t):
        if t <= T:
            return dance(t)
        p = keys.at(t)
        if t > t3:
            p = blend_into(p, IDLE, ease((t - t3) / (t_up - t3)))
        return p
    dur4 = t_up
    # her right hand through the sweep, round her root: where it is as the sweep begins and ends, ahead in the middle
    ts = [T + LUNGE["sweep"][0] + i / 240 for i in range(int((LUNGE["sweep"][1] - LUNGE["sweep"][0] + 0.12) * 240))]
    tips = [fingers_at(pose4(t), "right") for t in ts]
    bear = np.degrees(np.unwrap(np.radians([bearing(v) for v in tips])))
    a_, b_ = 0, int(np.argmin(bear))
    mid = min(range(a_, b_ + 1), key=lambda i: abs(bear[i]))
    reach = [math.hypot(v[0], v[2]) for v in tips[a_:b_ + 1]]
    high = [v[1] for v in tips[a_:b_ + 1]]
    m.update(hit_t=round(ts[mid], 3), again=round(T + LUNGE["again"], 3))
    sweep = [round(ts[a_], 3), round(ts[b_], 3)]
    rt_T = d.root(cap(T))
    extra = {"at": hh(tips[mid]), "sweep": sweep, "arc": [round(float(bear[a_]), 1), round(float(bear[b_]), 1)],
             "reach": round(float(np.mean(reach)) / HH, 3), "height": round(float(np.mean(high)) / HH, 3),
             "thorns": sweep, "thornsArc": [THORNS, -THORNS], "beats": {"sweep": round(sweep[0] - 0.04, 3), "thorns": sweep[0]},
             "land": hh([rt_T[0], 0.0, rt_T[1]])}
    root4 = lambda t: d.root(cap(min(t, T)))
    done("ic_4", m, pose4, dur4, root4, extra=extra)
    print(f"   ({m['src']} {m['s0']}-{m['s1']} s at {m['rate']}x: {T:.2f} s, down on her right foot; turned {d.turned:+.0f} "
          f"degrees more than the dancer; her root {math.hypot(*rt_T):.2f} m on. The sweep: her right hand from "
          f"{bear[a_]:+.0f} to {bear[b_]:+.0f} degrees ({sweep[0]:.3f} to {sweep[1]:.3f} s), {np.mean(reach):.2f} m out, "
          f"{np.mean(high):.2f} m up)")
    return clips, marks, notes


# ---------------------------------------------------------------- writing it

def main():
    clips, marks, notes = build()
    anim = {"fps": FPS, "forwardYaw": 3.1416, "hipsBone": "J_Bip_C_Hips", "hipsUnit": "hipsHeight",
            "clips": {name: mc.baked(frames, False) for name, frames in clips.items()}}
    for c in anim["clips"].values():            # (to three places: a quaternion's part to 0.0005, under a tenth of a degree)
        c["tracks"] = {b: [round(x, 3) + 0.0 for x in v] for b, v in c["tracks"].items()}
        c["hips"] = [round(x, 3) + 0.0 for x in c["hips"]]
    casts = {"fps": FPS, "clips": marks}
    head = ("// ice-casts-anim.js: written by tools/make-ice-casts-anim.py; do not edit by hand.\n"
            "// Her ice combo in the VFX gym (vfx-gym.html), for VRoid bones: ballet, a real dancer's (the CMU Graphics Lab\n"
            "// Motion Capture Database, subject 5: assets/animations/cmu), laid on her and cut to a fight's pace. Hips path\n"
            "// in hips heights, in place over her root; her root's way is `path`.\n"
            "// ICE_CASTS: how long each beat is (dur), when the ice leaves her hand (hit), which hand, when the next beat\n"
            "// may begin (cancel) or she may act again (again), where her fingers are as it leaves (at: her left, up, ahead\n"
            "// from where she stood, hips heights), her root's way (path: her left, ahead, hips heights, per frame). The\n"
            "// fourth (ic_4) also: when her hand's sweep begins and ends (sweep), where round her root her hand is then\n"
            "// (arc: degrees, 0 ahead, + to her left), how far out and how high it goes (reach, height: hips heights), when\n"
            "// it is over each end of the arc its thorns come up over (thorns; thornsArc: those ends, degrees), the beats of\n"
            "// her move the page is told (beats: sweep, thorns), and where her root is then (land: hips heights).\n"
            + "\n".join(notes) + "\n")
    path = os.path.join(REPO, "ice-casts-anim.js")
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(head + "export const CHARACTER_ANIM = " + json.dumps(anim, separators=(",", ":")) + ";\n"
                 + "export const ICE_CASTS = " + json.dumps(casts, separators=(",", ":")) + ";\n")
    print(f"wrote {path} ({os.path.getsize(path) // 1024} KB)")


if __name__ == "__main__":
    main()
