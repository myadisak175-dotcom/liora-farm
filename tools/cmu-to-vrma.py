#!/usr/bin/env python3
"""cmu-to-vrma.py: a capture from the CMU Graphics Lab Motion Capture Database (in the BVH conversion everyone uses, Bruce
Hahne's "MotionBuilder-friendly" release of 2010: bones named Hips, LowerBack, Spine, Spine1, Neck, Neck1, Head,
LeftShoulder, LeftArm, LeftForeArm, LeftHand, LeftUpLeg, LeftLeg, LeftFoot, LeftToeBase ...; its first frame a T-pose
facing +Z, 120 frames a second) -> a .vrma on the animation library's skeleton, made the way the library's own clips are
(turns of the bones away from T-pose, facing +Z, her left +X, the hips' place in the library skeleton's lengths), so the
posing kit reads it as it reads any library clip (tools/vrma_pose.py, tools/make-magic-jump-mocap.py: Clip).

Where they come from: mocap.cs.cmu.edu ("free for use in research and commercial projects worldwide"; the BVH release:
"CMU places no restrictions on the use of the original dataset, and I place no additional restrictions on the use of this
particular BVH conversion"), as kept on GitHub by una-dinosauria/cmu-mocap:
  https://raw.githubusercontent.com/una-dinosauria/cmu-mocap/master/data/005/05_11.bvh   (subject 5: ballet)

The retarget is the one tools/mixamo-to-vrma.mjs makes (three-vrm's for Mixamo): each bone's turn in the world away from
its rest, D = world(t) * world(rest)^-1, and its turn from its parent on the library skeleton D(parent)^-1 * D(bone). The
capture's rest is its first frame. Where that T-pose is not quite the library's (its arms are 8 degrees below level), the
arms are stood in the library's T-pose first (each swung to point as the library's does, its own twist kept), so that an
arm held level in the capture is level on her. Bones whose shape differs between the two skeletons (the collarbone, the
neck, the foot) are left as they are: their rest is each one's own rest. Bones the capture has two of where the library
has one (Neck, Neck1) take the lower one's turn; the library's head takes the capture's Head. Its fingers are not
captured: the library's are left straight (a tool that poses her hands sets them).

The hips' place: scaled by the library's hips height over the capture's (from the soles, in its T-pose), its floor where
its feet are lowest most of the time (2 % of its frames lower). Root motion is kept (where the hips go over the ground);
a tool that makes a game clip from it takes it out.

Usage (needs numpy):
  python3 tools/cmu-to-vrma.py OUT_DIR FILE.bvh[@FROM-TO][=NAME] [...]
    FROM-TO: the seconds of the capture to keep (from its first moving frame; default all), NAME: the file's name
  writes OUT_DIR/NAME.vrma at 60 frames a second.
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vrma_pose import Skeleton, TEMPLATE, quat_of, write_vrma  # noqa: E402

# library bone -> the capture's
MAP = {"hips": "Hips", "spine": "LowerBack", "chest": "Spine", "upperChest": "Spine1", "neck": "Neck", "head": "Head"}
for _side, _s in (("left", "Left"), ("right", "Right")):
    MAP.update({f"{_side}Shoulder": f"{_s}Shoulder", f"{_side}UpperArm": f"{_s}Arm", f"{_side}LowerArm": f"{_s}ForeArm",
                f"{_side}Hand": f"{_s}Hand", f"{_side}UpperLeg": f"{_s}UpLeg", f"{_side}LowerLeg": f"{_s}Leg",
                f"{_side}Foot": f"{_s}Foot", f"{_side}Toes": f"{_s}ToeBase"})
# the bones stood in the library's T-pose first (child each is pointed at)
STRAIGHTEN = {}
for _side in ("left", "right"):
    STRAIGHTEN.update({f"{_side}UpperArm": f"{_side}LowerArm", f"{_side}LowerArm": f"{_side}Hand",
                       f"{_side}UpperLeg": f"{_side}LowerLeg", f"{_side}LowerLeg": f"{_side}Foot"})
OUT_FPS = 60


# ---------------------------------------------------------------- reading a BVH

class Joint:
    def __init__(self, name, parent):
        self.name, self.parent = name, parent
        self.offset, self.channels, self.end = np.zeros(3), [], None


def _axis(axis, deg):
    a = math.radians(deg)
    c, s = math.cos(a), math.sin(a)
    if axis == "X":
        return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
    if axis == "Y":
        return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])


def read_bvh(path):
    """-> joints (parents first), data (frames x channels), seconds a frame."""
    toks = open(path).read().split()
    i, joints, stack, cur = 0, [], [], None
    while toks[i] != "MOTION":
        t = toks[i]
        if t in ("ROOT", "JOINT"):
            cur = Joint(toks[i + 1], stack[-1] if stack else None)
            joints.append(cur)
            i += 2
        elif t == "End":
            cur.end = np.array([float(x) for x in toks[i + 4:i + 7]])
            i += 8
        elif t == "{":
            stack.append(cur)
            i += 1
        elif t == "}":
            stack.pop()
            cur = stack[-1] if stack else None
            i += 1
        elif t == "OFFSET":
            cur.offset = np.array([float(x) for x in toks[i + 1:i + 4]])
            i += 4
        elif t == "CHANNELS":
            n = int(toks[i + 1])
            cur.channels = toks[i + 2:i + 2 + n]
            i += 2 + n
        else:
            i += 1
    nf, ft = int(toks[i + 2]), float(toks[i + 5])
    data = np.array([float(x) for x in toks[i + 6:]]).reshape(nf, -1)
    return joints, data, ft


def world(joints, row):
    """One frame: {joint: (world turn 3x3, world place)}, and each foot's lowest point (its toes' tip, its heel)."""
    out, col = {}, 0
    for j in joints:
        R, t = np.eye(3), j.offset.copy()
        for ch in j.channels:
            v = row[col]
            col += 1
            if ch.endswith("position"):
                t["XYZ".index(ch[0])] = v
            else:
                R = R @ _axis(ch[0], v)
        if j.parent is None:
            out[j.name] = (R, t)
        else:
            Rp, tp = out[j.parent.name]
            out[j.name] = (Rp @ R, tp + Rp @ t)
    return out


def soles(joints, W):
    """The lowest point of each foot (its toes' tip or its ankle)."""
    low = []
    for side in ("Left", "Right"):
        toe = next(j for j in joints if j.name == f"{side}ToeBase")
        R, p = W[toe.name]
        tip = p + R @ toe.end if toe.end is not None else p
        low.append(min(tip[1], W[f"{side}Foot"][1][1]))
    return min(low)


# ---------------------------------------------------------------- the retarget

def convert(path, out_dir, span=None, name=None):
    joints, data, ft = read_bvh(path)
    sk = Skeleton(TEMPLATE)
    rest = world(joints, data[0])
    frames = data[1:]                                        # (the first is the added T-pose)
    fps = 1.0 / ft
    if span:
        a, b = int(round(span[0] * fps)), int(round(span[1] * fps)) + 1
        frames = frames[max(0, a):min(len(frames), b)]
    step = max(1, int(round(fps / OUT_FPS)))
    frames = frames[::step]
    W = [world(joints, row) for row in frames]

    # the library's bones, parents first
    order, seen = [], set()

    def visit(b):
        if b in seen:
            return
        if sk.parent.get(b):
            visit(sk.parent[b])
        seen.add(b)
        order.append(b)
    for b in sk.node:
        visit(b)

    # rest: each bone's turn in the world (the arms and legs stood in the library's T-pose first)
    S = {}
    rest_inv = {}
    for b in order:
        if b not in MAP:
            continue
        p = sk.parent.get(b)
        while p and p not in MAP:
            p = sk.parent.get(p)
        Sp = S.get(p, np.eye(3)) if p else np.eye(3)
        S[b] = Sp
        c = STRAIGHTEN.get(b)
        if c:
            now = rest[MAP[c]][1] - rest[MAP[b]][1]
            if np.linalg.norm(now) > 1e-6:
                now = Sp @ (now / np.linalg.norm(now))
                want = sk.offset[c] / np.linalg.norm(sk.offset[c])
                axis = np.cross(now, want)
                s_, c_ = float(np.linalg.norm(axis)), float(np.dot(now, want))
                if s_ > 1e-9:
                    x, y, z = axis / s_
                    k = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]])
                    S[b] = (np.eye(3) + s_ * k + (1 - c_) * (k @ k)) @ Sp
        rest_inv[b] = (S[b] @ rest[MAP[b]][0]).T

    # the hips: the capture's floor and scale
    floor = float(np.percentile([soles(joints, w) for w in W], 2))
    rest_floor = soles(joints, rest)
    scale = float(sk.offset["hips"][1]) / (rest[MAP["hips"]][1][1] - rest_floor)

    times = np.arange(len(W)) / OUT_FPS * (step * OUT_FPS / fps)
    rot = {b: [] for b in sk.node}
    hips = []
    for w in W:
        D = {}
        for b in order:
            if b in MAP:
                D[b] = w[MAP[b]][0] @ rest_inv[b]
            elif sk.parent.get(b) in D and b.endswith(("Proximal", "Intermediate", "Distal", "Metacarpal")):
                pass                                          # (fingers: straight)
        for b in sk.node:
            if b in D:
                p = sk.parent.get(b)
                Ml = D[p].T @ D[b] if p else D[b]
            else:
                Ml = np.eye(3)
            q = quat_of(Ml)
            if rot[b] and np.dot(rot[b][-1], q) < 0:
                q = -q
            rot[b].append(q)
        hp = w[MAP["hips"]][1]
        hips.append([hp[0] * scale, (hp[1] - floor) * scale, hp[2] * scale])
    rot = {b: np.array(v) for b, v in rot.items()}
    name = name or os.path.splitext(os.path.basename(path))[0]
    out = os.path.join(out_dir, f"{name}.vrma")
    write_vrma(out, sk, times, rot, np.array(hips), name, "liora-farm tools/cmu-to-vrma.py")
    print(f"{name}: {os.path.basename(path)} {span[0] if span else 0:.2f}-{span[1] if span else times[-1]:.2f} s, "
          f"{len(W)} frames at {OUT_FPS}; hips {rest[MAP['hips']][1][1] - rest_floor:.2f} -> {sk.offset['hips'][1]:.3f} "
          f"(x{scale:.4f}), floor {floor:.2f} -> {out}")
    return out


def main():
    if len(sys.argv) < 3:
        print(__doc__)
        sys.exit(1)
    out_dir = sys.argv[1]
    os.makedirs(out_dir, exist_ok=True)
    for arg in sys.argv[2:]:
        name = None
        if "=" in arg:
            arg, name = arg.split("=", 1)
        span = None
        if "@" in arg:
            arg, r = arg.split("@", 1)
            span = tuple(float(x) for x in r.split("-"))
        convert(arg, out_dir, span, name)


if __name__ == "__main__":
    main()
