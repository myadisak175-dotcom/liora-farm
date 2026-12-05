#!/usr/bin/env python3
"""Simulate a ball of fire going to smoke as a fluid, in three dimensions, and bake it to a flipbook the game can draw.

The way a studio does it (6 Dec 2026: "ทำ ไง ดี ให้ effect เราใกล้เคียง unreal. Houdini Niagara กว่านี้"; of four things
found missing she chose this one first): the fire and the smoke are worked out by a fluid solver, as Houdini's Pyro does,
and what it gives is rendered to pictures a game engine plays on its particles, as Niagara does. The game's older
flipbook (tools/make-pyro-flipbook.mjs) is a flat simulation puffed up to look round: one clip, 128 px, its shape all but
still. This one is a real volume:

  the solver    an incompressible fluid on an N x N x N grid (N 128), periodic, seen from a frame that goes with the
                puff. Each step: buoyancy (hot gas rises, the cap rolls over into a ring), turbulence, vorticity
                confinement (the small curls a coarse grid would lose are fed back), a pressure projection in Fourier
                space that also lets the hot gas expand (the blast), then advection: semi-Lagrangian for the velocity,
                MacCormack for the smoke and the heat, which keeps their edges crisp. The heat cools, so the fire dies
                out of the smoke from its edges in; late on the smoke is eaten away into wisps.
  the render    the volume seen from the camera's side, straight on. For each of six lights (from the right, the left,
                above, below, the front, behind) the light that reaches each cell through the smoke and from there the
                camera: the game then lights a puff by the real sun whichever way its card is turned. With them: how
                opaque, how hot (the fire seen through what smoke is in front of it), how much the fire inside lights
                the smoke round it, and which way the smoke is moving (the game slides each frame toward the next by
                it, so 32 frames play smoothly however slowly).
  the atlases   VARIANTS clips of FRAMES frames, no two puffs alike:
                  assets/vfx/pyro3d-pos.webp   R from above, G from the right, B from the left, A how opaque
                                               (the two light atlases: 1920 x 1920, WebP, colours a little lossy)
                  assets/vfx/pyro3d-neg.webp   R from below, G from the front, B from behind, A 1 - how hot (so that
                                               a browser that multiplies a picture's colours by its alpha loses
                                               them only under the fire, where they are not looked at)
                  assets/vfx/pyro3d-mot.png    R, G which way it moves (0.5: still; FLOW_MAX of a tile at 0 and 1,
                                               G up the picture), B how much the fire inside lights it
                tile `variant * FRAMES + frame`, COLS to a row, from the top left. Read by vfx-pyro3d-flipbook.js.

  python3 tools/make-pyro3d-flipbook.py                    everything, at full size (about six minutes on two cores)
  python3 tools/make-pyro3d-flipbook.py --n 64 --look DIR  a quick look: a small simulation, its pictures put in DIR and
                                                           nothing written to assets (--variants 0,2: only those)

Needs numpy, scipy and Pillow with WebP.
"""
import argparse
import math
import os
import sys
import time
from multiprocessing import Pool

import numpy as np
import scipy.fft as sfft
from PIL import Image
from scipy import ndimage

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets', 'vfx')

FRAMES = 32          # frames of a clip
VARIANTS = 3         # clips
TILE = 192           # px of a frame in the two light atlases
MOT_TILE = 96        # px of a frame in the motion atlas
COLS = 10            # frames to a row of an atlas (10 x 10 of 192 px: 1920 x 1920, 96 of them used)
SUB = 4              # steps of the solver to a frame
FLOW_MAX = 0.08      # the motion atlas's full scale: this much of a tile's width from one frame to the next
SEEDS = (20261206, 20261207, 20261211)

# The puff. Lengths are parts of the box's width, times parts of the clip's length (a clip is 1 long).
P = dict(
    radius=0.142,        # the ball of fire at the start
    lumps=0.30,          # how lumpy that ball is (of its radius)
    view=0.90,           # how much of the box's width a tile shows (the puff is kept clear of the box's sides)
    expand=13.0,         # how fast the ball expands at the start (its volume, per unit of time) ...
    expand_for=0.08,     # ... dying away over this long: the blast
    expand_lumps=0.55,   # ... and how unevenly: where it expands most, a lobe swells out
    buoyancy=2.6,        # how hard heat lifts (box widths per time squared, at full heat)
    weight=0.9,          # how hard smoke that has cooled sinks back
    cooling=2.0,         # how fast the heat goes (per unit of time)
    cooling_hot=1.5,     # ... and how much faster while it is hottest (fire radiates its heat away)
    turbulence=1.5,      # the stirring of the smoke (box widths per time squared) ...
    turbulence_for=0.55,  # ... dying away over this long
    confinement=3.2,     # vorticity confinement, at N 128
    drag=0.9,            # how fast the air's motion dies (per unit of time)
    erode_from=0.40,     # from when the smoke is eaten away into wisps ...
    erode=2.6,           # ... and how fast, by the end, where it is eaten fastest (density per unit of time)
    thin=2.0,            # and how fast all of it thins, by the end (per unit of time)
    spread=0.035,        # and how much of each cell's smoke spreads to its neighbours in a step, by the end
    kappa=0.20,          # how opaque a cell full of smoke is, at N 128
    light_reach=0.85,    # of that, how opaque the smoke is to the six lights
    fire_from=0.30,      # heat from which fire shows ...
    fire_full=0.85,      # ... and from which it is at its brightest
)


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def band_noise(n, rng, lo, hi, slope=0.0, m=48):
    """A random field, the same whatever n: its waves between lo and hi to the box, made on an m^3 grid and carried over."""
    w = rng.standard_normal((m, m, m)).astype(np.float32)
    spec = sfft.rfftn(w)
    k1 = sfft.fftfreq(m, 1.0 / m)
    kz = sfft.rfftfreq(m, 1.0 / m)
    kk = np.sqrt(k1[:, None, None] ** 2 + k1[None, :, None] ** 2 + kz[None, None, :] ** 2)
    spec = spec * (((kk >= lo) & (kk <= hi)) * np.where(kk > 0, kk, 1.0) ** slope)
    h = m // 2
    big = np.zeros((n, n, n // 2 + 1), np.complex64)
    to = np.r_[0:h, n - h + 1:n]
    frm = np.r_[0:h, h + 1:m]
    big[np.ix_(to, to, np.arange(h))] = spec[np.ix_(frm, frm, np.arange(h))]
    f = sfft.irfftn(big, s=(n, n, n), workers=2).astype(np.float32)
    return f / f.std()


class Fluid:
    """The solver. Fields are [x, y, z], y up; a cell is 1 wide; velocities are cells per unit of time."""

    def __init__(self, n, seed, p=P):
        self.n, self.p = n, p
        rng = np.random.default_rng(seed)
        k = (2.0 * np.pi / n) * sfft.fftfreq(n, 1.0 / n).astype(np.float32)
        kz = (2.0 * np.pi / n) * sfft.rfftfreq(n, 1.0 / n).astype(np.float32)
        k[n // 2] = 0.0
        kz[-1] = 0.0          # (the wave of two cells has no slope a grid can tell)
        self.kx, self.ky, self.kz = k[:, None, None], k[None, :, None], kz[None, None, :]
        self.k2 = self.kx ** 2 + self.ky ** 2 + self.kz ** 2
        self.k2[self.k2 == 0] = 1.0          # (no slope there to take anything out by)
        g = np.arange(n, dtype=np.float32)
        gx, gy, gz = np.meshgrid(g, g, g, indexing='ij')
        self.gx, self.gy, self.gz = gx.reshape(-1), gy.reshape(-1), gz.reshape(-1)

        # the ball of fire: lumpy, hot, full of smoke, a soft skin two cells deep
        c = (n - 1) / 2.0
        dx, dy, dz = (gx - c) / n, (gy - c) / n, (gz - c) / n
        r = np.sqrt(dx * dx + dy * dy + dz * dz)
        lump = band_noise(n, rng, 1.5, 5.0, -1.0)
        rad = p['radius'] * (1.0 + p['lumps'] * 0.5 * lump)
        ball = smoothstep(1.0, -1.0, (r - rad) * n / 2.0).astype(np.float32)
        self.rho = ball.copy()
        self.heat = (ball * (0.82 + 0.18 * np.clip(band_noise(n, rng, 2.0, 7.0, -0.5), -1, 1))).astype(np.float32)

        # the air: still, but for a stir inside and round the ball; and two fields to stir it by, turned into one another
        def swirl(lo, hi):
            f = [band_noise(n, rng, lo, hi, -1.2) for _ in range(3)]
            return [a.astype(np.float32) for a in self.project(*f)]
        near = smoothstep(2.4, 0.6, r / p['radius']).astype(np.float32)
        s0 = swirl(2.0, 9.0)
        self.u, self.v, self.w = (a * near * (0.55 * n) for a in s0)
        self.stir = (swirl(3.0, 12.0), swirl(3.0, 12.0))
        self.swell = (1.0 + p['expand_lumps'] * np.clip(band_noise(n, rng, 2.0, 6.0, -1.0), -1.6, 1.6)).astype(np.float32)
        # what eats the smoke away late on: a pattern carried with the smoke, so the holes it makes go with the flow
        self.eat = smoothstep(-1.0, 1.2, band_noise(n, rng, 5.0, 14.0, -0.6)).astype(np.float32)

        edge = np.minimum(g, n - 1 - g) / (0.05 * n)
        e1 = smoothstep(0.0, 1.0, edge).astype(np.float32)
        self.sponge = e1[:, None, None] * e1[None, :, None] * e1[None, None, :]
        self.t = 0.0
        self.drift = np.zeros(3, np.float32)      # how fast the frame goes with the puff (cells per unit of time)

    # --- the pieces of a step
    def project(self, u, v, w, src=None):
        """Take out of (u, v, w) what makes the air pile up or thin, but for src: what the air is to expand by."""
        U, V, W = (sfft.rfftn(a, workers=2) for a in (u, v, w))
        div = 1j * (self.kx * U + self.ky * V + self.kz * W)
        if src is not None:
            div -= sfft.rfftn(src, workers=2)
        phi = div / (-self.k2)
        phi[0, 0, 0] = 0.0
        U -= 1j * self.kx * phi
        V -= 1j * self.ky * phi
        W -= 1j * self.kz * phi
        U[0, 0, 0] = V[0, 0, 0] = W[0, 0, 0] = 0.0     # (the box as a whole goes nowhere)
        s = u.shape
        return tuple(sfft.irfftn(a, s=s, workers=2).astype(np.float32) for a in (U, V, W))

    def trace(self, px, py, pz):
        """Where in the grid the points (px, py, pz) are: the eight cells round each, and how far between them."""
        n = self.n
        out = []
        for q in (px, py, pz):
            q0 = np.floor(q)
            i0 = q0.astype(np.int32) % n
            i1 = i0 + 1
            i1[i1 == n] = 0
            out.append((i0, i1, (q - q0).astype(np.float32)))
        (i0, i1, fx), (j0, j1, fy), (k0, k1, fz) = out
        a0, a1 = i0 * n, i1 * n
        b00, b01, b10, b11 = (a0 + j0) * n, (a0 + j1) * n, (a1 + j0) * n, (a1 + j1) * n
        return (b00 + k0, b00 + k1, b01 + k0, b01 + k1, b10 + k0, b10 + k1, b11 + k0, b11 + k1), fx, fy, fz

    @staticmethod
    def sample(f, tr, bounds=False):
        """f at the traced points; with bounds, also the least and the most of the eight cells round each."""
        idx, fx, fy, fz = tr
        ff = f.reshape(-1)
        c = [ff[i] for i in idx]
        c00 = c[0] + (c[1] - c[0]) * fz
        c01 = c[2] + (c[3] - c[2]) * fz
        c10 = c[4] + (c[5] - c[4]) * fz
        c11 = c[6] + (c[7] - c[6]) * fz
        c0 = c00 + (c01 - c00) * fy
        c1 = c10 + (c11 - c10) * fy
        val = c0 + (c1 - c0) * fx
        if not bounds:
            return val
        lo, hi = c[0].copy(), c[0].copy()
        for a in c[1:]:
            np.minimum(lo, a, out=lo)
            np.maximum(hi, a, out=hi)
        return val, lo, hi

    def confine(self, dt):
        """Vorticity confinement: push the air round each whirl, so the small ones a coarse grid smooths away stay."""
        u, v, w = self.u, self.v, self.w

        def d(f, ax):
            return 0.5 * (np.roll(f, -1, ax) - np.roll(f, 1, ax))
        wx = d(w, 1) - d(v, 2)
        wy = d(u, 2) - d(w, 0)
        wz = d(v, 0) - d(u, 1)
        mag = np.sqrt(wx * wx + wy * wy + wz * wz)
        nx, ny, nz = d(mag, 0), d(mag, 1), d(mag, 2)
        inv = 1.0 / (np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-5 * (mag.max() + 1e-6))
        nx *= inv
        ny *= inv
        nz *= inv
        e = self.p['confinement'] * (self.n / 128.0) * dt
        self.u += e * (ny * wz - nz * wy)
        self.v += e * (nz * wx - nx * wz)
        self.w += e * (nx * wy - ny * wx)

    def step(self, dt):
        p, n, t = self.p, self.n, self.t
        hot = np.clip(self.heat, 0.0, 1.0)

        # what pushes the air: heat lifts, cooled smoke weighs, the stir, the whirls kept
        self.v += dt * n * (p['buoyancy'] * hot - p['weight'] * self.rho * (1.0 - hot))
        a = p['turbulence'] * math.exp(-t / p['turbulence_for']) * n * dt
        if a > 1e-4 * n * dt:
            ph = 2.0 * math.pi * t * 0.9
            ca, sa = math.cos(ph), math.sin(ph)
            m = a * np.clip(self.rho * 1.5, 0.0, 1.0)
            for k, f in enumerate((self.u, self.v, self.w)):
                f += m * (ca * self.stir[0][k] + sa * self.stir[1][k])
        self.confine(dt)
        damp = math.exp(-p['drag'] * dt)
        self.u *= damp
        self.v *= damp
        self.w *= damp

        # the air neither piles up nor thins, but where the hot gas is expanding
        src = (p['expand'] * math.exp(-t / p['expand_for'])) * np.clip(self.rho * 1.5, 0.0, 1.0) * self.swell
        self.u, self.v, self.w = self.project(self.u, self.v, self.w, src)

        # the frame goes with the puff: its smoke's own drift taken off, and what brings its middle back to the middle
        mass = float(self.rho.sum()) + 1e-6
        rr = self.rho.reshape(-1)
        mid = (n - 1) / 2.0
        self.drift = np.array([
            float((rr * f.reshape(-1)).sum()) / mass + 3.0 * (float((rr * g).sum()) / mass - mid)
            for f, g in ((self.u, self.gx), (self.v, self.gy), (self.w, self.gz))], np.float32)
        ua, va, wa = (f.reshape(-1) - d for f, d in zip((self.u, self.v, self.w), self.drift))

        # carried by the air: back along where each cell's air came from (a half step, then the whole step by the air there)
        half = self.trace(self.gx - 0.5 * dt * ua, self.gy - 0.5 * dt * va, self.gz - 0.5 * dt * wa)
        um, vm, wm = (self.sample(f, half) for f in (ua, va, wa))
        back = self.trace(self.gx - dt * um, self.gy - dt * vm, self.gz - dt * wm)
        fwd = self.trace(self.gx + dt * um, self.gy + dt * vm, self.gz + dt * wm)
        shape = self.u.shape
        nu, nv, nw = (self.sample(f, back).reshape(shape) for f in (self.u, self.v, self.w))
        late = float(smoothstep(p['erode_from'], 1.0, t))
        keep = 0.5 - 0.2 * late            # (thin smoke sharpened as hard as thick shows the grid it is on: a woven look)
        for name in ('rho', 'heat'):
            f = getattr(self, name)
            f1, lo, hi = self.sample(f, back, bounds=True)
            f2 = self.sample(f1, fwd)                                # (MacCormack: carried back again, and half the
            f1 += keep * (f.reshape(-1) - f2)                        # difference from where it began given back)
            np.clip(f1, lo, hi, out=f1)
            setattr(self, name, f1.reshape(shape))
        self.u, self.v, self.w = nu, nv, nw
        self.eat = self.sample(self.eat, back).reshape(shape)

        # the heat goes (fastest while hottest), and late on the smoke is eaten away into wisps and thins
        self.heat *= np.exp(-dt * p['cooling'] * (1.0 + p['cooling_hot'] * np.clip(self.heat, 0.0, 1.0) ** 2))
        if late > 0:
            self.rho -= (dt * p['erode'] * late) * self.eat
            np.maximum(self.rho, 0.0, out=self.rho)
            self.rho *= math.exp(-dt * p['thin'] * late)
            a = p['spread'] * late * (n / 128.0) ** 2
            r = self.rho
            self.rho = (1.0 - 6.0 * a) * r + a * (np.roll(r, 1, 0) + np.roll(r, -1, 0) + np.roll(r, 1, 1) + np.roll(r, -1, 1)
                                                + np.roll(r, 1, 2) + np.roll(r, -1, 2))
        self.rho *= self.sponge
        self.heat *= self.sponge
        self.t += dt


def render(sim, dt_frame, p=P):
    """The volume as the camera sees it (from +z, looking along -z): the sums a frame of the atlases is made of.

    Every picture is [x, y] and already weighted by how opaque the smoke is there (divide by 'alpha' for the value)."""
    n = sim.n
    kap = p['kappa'] * 128.0 / n                 # (the same puff is as opaque at any n)
    tv = kap * sim.rho
    seen = np.cumsum(tv[:, :, ::-1], axis=2)[:, :, ::-1] - tv          # the smoke between each cell and the camera
    wgt = np.exp(-seen) * (1.0 - np.exp(-tv))                          # how much of each cell the camera sees
    out = {'alpha': wgt.sum(axis=2)}

    def reach(tau):
        # light through tau of smoke; the two longer tails stand for light scattered on its way (smoke is not ink)
        t = tau * p['light_reach']
        return 0.72 * np.exp(-t) + 0.22 * np.exp(-0.30 * t) + 0.06 * np.exp(-0.07 * t)

    for name, ax, rev in (('right', 0, True), ('left', 0, False), ('top', 1, True), ('bottom', 1, False),
                          ('front', 2, True), ('back', 2, False)):
        src = np.flip(tv, ax) if rev else tv
        tau = np.cumsum(src, axis=ax) - 0.5 * src
        if rev:
            tau = np.flip(tau, ax)
        # (a light is not a line: shadows straight down the grid's rows were streaks in the smoke)
        soft = [0.0 if a == ax else n / 64.0 for a in range(3)]
        out[name] = (wgt * reach(ndimage.gaussian_filter(tau, soft, mode='wrap'))).sum(axis=2)

    fire = smoothstep(p['fire_from'], p['fire_full'], sim.heat)
    out['heat'] = (wgt * fire).sum(axis=2)
    glow = ndimage.gaussian_filter(fire * np.clip(sim.rho * 2.0, 0.0, 1.0), 0.055 * n, mode='wrap')
    out['firelit'] = (wgt * np.clip(glow * 3.2, 0.0, 1.0)).sum(axis=2)
    k = dt_frame / (n * p['view'])               # cells per unit of time -> parts of the tile's width per frame
    out['mx'] = (wgt * (sim.u - sim.drift[0])).sum(axis=2) * k
    out['my'] = (wgt * (sim.v - sim.drift[1])).sum(axis=2) * k
    return {a: b.astype(np.float32) for a, b in out.items()}


def simulate(args):
    """One clip: FRAMES pictures of the puff of this seed, each as render gives it."""
    n, seed, quiet = args
    sim = Fluid(n, seed)
    dt = 1.0 / (FRAMES * SUB)
    frames = []
    t0 = time.time()
    for f in range(FRAMES):
        frames.append(render(sim, 1.0 / FRAMES))
        for _ in range(SUB):
            sim.step(dt)
        if not quiet:
            print(f'  seed {seed}: frame {f + 1}/{FRAMES}, {time.time() - t0:.0f} s', flush=True)
    return frames


def picture(a, size, signed=False):
    """The middle (P['view'] of it) of a render's [x, y] picture as an image's rows and columns (the top first), at size px."""
    n = a.shape[0]
    cut = int(round(n * (1.0 - P['view']) / 2.0))
    img = np.ascontiguousarray(a[cut:n - cut, cut:n - cut].T[::-1])
    out = ndimage.zoom(img, size / img.shape[0], order=3, mode='grid-constant', cval=0.0, grid_mode=True)
    return out if signed else np.clip(out, 0.0, None)


def RIM(size):
    """Nothing of a puff reaches its tile's edge: a stray wisp is faded out over the last tenth of the way there."""
    g = (np.arange(size) + 0.5) / size * 2.0 - 1.0
    r = np.sqrt(g[None, :] ** 2 + g[:, None] ** 2)
    return smoothstep(0.98, 0.86, r).astype(np.float32)


def tiles_of(frames, size):
    """A clip's frames at size px: each quantity divided by how opaque (and carried a little past the smoke's edge,
    so that the game's blending of neighbouring pixels finds no dark rim there)."""
    out = []
    for fr in frames:
        a = picture(fr['alpha'], size) * RIM(size)
        soft = ndimage.gaussian_filter(a, size / 64.0) + 1e-5
        t = {'alpha': np.clip(a, 0.0, 1.0)}
        for name, v in fr.items():
            if name == 'alpha':
                continue
            pv = picture(v, size, signed=name in ('mx', 'my')) * RIM(size)
            near = pv / np.maximum(a, 1e-5)
            far = ndimage.gaussian_filter(pv, size / 64.0) / soft
            k = np.clip(a / 0.10, 0.0, 1.0)
            t[name] = near * k + far * (1.0 - k)
        out.append(t)
    return out


def atlas(tiles, size, make):
    """An atlas of every clip's frames: make(tile) gives a frame's channels (each 0..1)."""
    rows = math.ceil(len(tiles) / COLS)
    ch = len(make(tiles[0]))
    img = np.zeros((rows * size, COLS * size, ch), np.float32)
    for i, t in enumerate(tiles):
        r, c = divmod(i, COLS)
        img[r * size:(r + 1) * size, c * size:(c + 1) * size] = np.stack(make(t), axis=-1)
    return (np.clip(img, 0.0, 1.0) * 255.0 + 0.5).astype(np.uint8)


def write(clips):
    lit = [t for frames in clips for t in tiles_of(frames, TILE)]
    mot = [t for frames in clips for t in tiles_of(frames, MOT_TILE)]
    edge = max(max(t['alpha'][0].max(), t['alpha'][-1].max(), t['alpha'][:, 0].max(), t['alpha'][:, -1].max()) for t in lit)
    if edge > 0.02:
        sys.exit(f'the smoke reaches the edge of its tile (as opaque as {edge:.2f} there): it would be cut off')
    pos = atlas(lit, TILE, lambda t: (t['top'], t['right'], t['left'], t['alpha']))
    neg = atlas(lit, TILE, lambda t: (t['bottom'], t['front'], t['back'], 1.0 - np.clip(t['heat'], 0.0, 1.0)))
    mv = atlas(mot, MOT_TILE, lambda t: (0.5 + 0.5 * t['mx'] / FLOW_MAX, 0.5 + 0.5 * t['my'] / FLOW_MAX, t['firelit']))
    over = max(max(np.abs(t['mx']).max(), np.abs(t['my']).max()) for t in mot) / FLOW_MAX
    os.makedirs(OUT, exist_ok=True)
    # (WebP, its colours a little lossy, its alpha exact: a third of the size of the same pictures kept exactly, 1.2 MB
    # for 3.4, and the light on smoke is too soft a thing for the difference to show: 1 part in 255 on average)
    for name, img in (('pyro3d-pos.webp', pos), ('pyro3d-neg.webp', neg)):
        Image.fromarray(img, 'RGBA').save(os.path.join(OUT, name), quality=92, method=6, exact=True, alpha_quality=100, use_sharp_yuv=True)
    Image.fromarray(mv, 'RGB').save(os.path.join(OUT, 'pyro3d-mot.png'), optimize=True)
    for name in ('pyro3d-pos.webp', 'pyro3d-neg.webp', 'pyro3d-mot.png'):
        print(f'{name}: {os.path.getsize(os.path.join(OUT, name)) / 1024:.0f} KB')
    print(f'{len(clips)} clips of {FRAMES} frames; the fastest smoke moves {over:.2f} of the motion atlas\'s full scale; '
          f'at the tiles\' edges the smoke is at most {edge:.3f} opaque')


def look(clips, where, n):
    """Pictures to judge a simulation by: each clip lit from the upper right over grey, its fire painted in."""
    os.makedirs(where, exist_ok=True)
    sun = np.array([0.50, 0.72, 0.48])
    sun /= np.linalg.norm(sun)
    size = 128
    for v, frames in clips:
        tiles = tiles_of(frames, size)
        rows = []
        for t in tiles:
            lit = t['right'] * sun[0] + t['top'] * sun[1] + t['front'] * sun[2]
            smoke = 0.03 + 0.34 * np.clip(lit, 0, 1.2)[..., None] * np.array([1.0, 0.98, 0.97])
            smoke = smoke + t['firelit'][..., None] * np.array([0.55, 0.16, 0.03]) * 0.8
            h = t['heat'][..., None]
            fire = np.clip(np.stack([1.6 * h[..., 0] ** 0.6 + 0.2, 1.5 * h[..., 0] ** 1.5, 1.3 * h[..., 0] ** 3.2], -1), 0, 1.4)
            col = smoke * (1 - np.clip(h * 1.6, 0, 1)) + fire * np.clip(h * 1.6, 0, 1)
            a = t['alpha'][..., None]
            rows.append(np.clip(col * a + 0.60 * (1 - a), 0, 1))
        sheet = np.concatenate([np.concatenate(rows[r * 8:(r + 1) * 8], axis=1) for r in range(FRAMES // 8)], axis=0)
        Image.fromarray((sheet * 255).astype(np.uint8)).save(os.path.join(where, f'look-n{n}-v{v}.png'))
        np.savez_compressed(os.path.join(where, f'tiles-n{n}-v{v}.npz'),
                            **{f'{k}{i}': t[k] for i, t in enumerate(tiles) for k in t})
        print(os.path.join(where, f'look-n{n}-v{v}.png'))


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--n', type=int, default=128)
    ap.add_argument('--variants', default=','.join(str(i) for i in range(VARIANTS)))
    ap.add_argument('--look', default='')
    ap.add_argument('--jobs', type=int, default=2)
    a = ap.parse_args()
    which = [int(s) for s in a.variants.split(',')]
    jobs = [(a.n, SEEDS[v], len(which) > 1) for v in which]
    t0 = time.time()
    if len(jobs) > 1 and a.jobs > 1:
        with Pool(min(a.jobs, len(jobs))) as pool:
            clips = pool.map(simulate, jobs)
    else:
        clips = [simulate(j) for j in jobs]
    print(f'simulated in {time.time() - t0:.0f} s')
    if a.look:
        look(list(zip(which, clips)), a.look, a.n)
    elif a.n != 128 or which != list(range(VARIANTS)):
        sys.exit('the atlases are written only from every clip at --n 128 (use --look DIR for a quick look)')
    else:
        write(clips)
