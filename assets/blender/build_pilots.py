"""Builds the three robot pilots (Bolt, Nova, Zuri) procedurally. Run inside Blender.

Orientation: standing along +Z, feet on z = 0, origin between the feet, facing -Y.
Replaces any existing objects named PilotBolt / PilotNova / PilotZuri in the "Pilots" collection.
"""
import os, sys
from contextlib import contextmanager
from math import cos, sin, pi, radians, degrees, atan2, sqrt, copysign

if "__file__" in globals():
    _d = os.path.dirname(os.path.abspath(__file__))
    if _d not in sys.path:
        sys.path.insert(0, _d)

from mathutils import Matrix, Vector
from meshkit import Builder, material, lerp

# material slots shared by all three robots (each robot has its own material list in this order)
FRAME, BLACK, MAIN, ACC, GLOW, SECOND, X1, X2 = range(8)


def Tr(x, y, z):
    return Matrix.Translation((x, y, z))


def Rx(deg):
    return Matrix.Rotation(radians(deg), 4, "X")


def Ry(deg):
    return Matrix.Rotation(radians(deg), 4, "Y")


def Rz(deg):
    return Matrix.Rotation(radians(deg), 4, "Z")


class PB(Builder):
    """Builder with a transform stack, vertical lofts, faceted ellipsoids and conforming shell panels."""

    def __init__(self, mats, chamfer=0.3, round_n=0):
        super().__init__(mats)
        self.T = Matrix.Identity(4)
        self.chamfer = chamfer
        self.round_n = round_n  # > 0: superellipse sections with this many sides instead of chamfered boxes

    def add(self, verts, faces, m):
        o = len(self.V)
        for v in verts:
            p = self.T @ Vector(v)
            self.V.append((self.S * p.x, p.y, p.z))
        for i, f in enumerate(faces):
            self.F.append([j + o for j in f])
            self.M.append(m if isinstance(m, int) else m[i])

    @contextmanager
    def at(self, mat):
        old = self.T
        self.T = old @ mat
        try:
            yield
        finally:
            self.T = old

    def prof(self, w, d, c=None):
        if self.round_n and c is None:
            n, e = self.round_n, 2.0 / 2.7
            out = []
            for i in range(n):
                a = 2 * pi * (i + 0.5) / n - pi / 2
                ca, sa = cos(a), sin(a)
                out.append((w * copysign(abs(ca) ** e, ca), d * copysign(abs(sa) ** e, sa)))
            return out
        c = self.chamfer if c is None else c
        k = c * min(w, d)
        return [(-w + k, -d), (w - k, -d), (w, -d + k), (w, d - k), (w - k, d), (-w + k, d), (-w, d - k), (-w, -d + k)]

    def stack(self, secs, m, c=None):
        """Vertical loft through sections (z, half_width, half_depth[, y_offset[, x_offset]])."""
        rings = []
        for s in secs:
            z, w, d = s[:3]
            yo = s[3] if len(s) > 3 else 0.0
            xo = s[4] if len(s) > 4 else 0.0
            rings.append([(xo + x, yo + y, z) for x, y in self.prof(w, d, c)])
        n = len(rings[0])
        for i in range(len(rings) - 1):
            self.add(rings[i] + rings[i + 1], [(j, (j + 1) % n, n + (j + 1) % n, n + j) for j in range(n)],
                     m if isinstance(m, int) else m[i])
        self.add(rings[0], [tuple(range(n))], m if isinstance(m, int) else m[0])
        self.add(rings[-1], [tuple(range(n))], m if isinstance(m, int) else m[-1])

    def ball(self, c, r, m, n=12, k=6, axis="Z"):
        """Faceted ellipsoid. Pole axis Z, Y (band 0 at the front, -Y) or X. m: index or fn(band, segment)."""
        rx, ry, rz = (r, r, r) if isinstance(r, (int, float)) else r

        def pt(ax, s, a):
            if axis == "Z":
                d = (s * cos(a), s * sin(a), ax)
            elif axis == "Y":
                d = (s * cos(a), ax, s * sin(a))
            else:
                d = (ax, s * cos(a), s * sin(a))
            return (c[0] + rx * d[0], c[1] + ry * d[1], c[2] + rz * d[2])

        verts = [pt(-1, 0, 0)]
        for i in range(1, k):
            th = pi * i / k
            verts += [pt(-cos(th), sin(th), 2 * pi * j / n) for j in range(n)]
        verts.append(pt(1, 0, 0))
        last = len(verts) - 1
        faces, ms = [], []
        mf = m if callable(m) else (lambda i, j: m)
        for j in range(n):
            faces.append((0, 1 + j, 1 + (j + 1) % n))
            ms.append(mf(0, j))
        for i in range(1, k - 1):
            a, b = 1 + (i - 1) * n, 1 + i * n
            for j in range(n):
                faces.append((a + j, a + (j + 1) % n, b + (j + 1) % n, b + j))
                ms.append(mf(i, j))
        a = 1 + (k - 2) * n
        for j in range(n):
            faces.append((a + j, a + (j + 1) % n, last))
            ms.append(mf(k - 1, j))
        self.add(verts, faces, ms)

    def shell(self, c, r, dirfn, nu, nv, t, m, inset=0.015):
        """Raised panel hugging an ellipsoid. dirfn(u, v) -> direction for u, v in 0..1."""
        rm = min(r)
        ko, ki = 1 + t / rm, 1 - inset / rm
        verts = []
        for k in (ko, ki):
            for i in range(nu + 1):
                for j in range(nv + 1):
                    d = Vector(dirfn(i / nu, j / nv)).normalized()
                    verts.append((c[0] + r[0] * d.x * k, c[1] + r[1] * d.y * k, c[2] + r[2] * d.z * k))
        N = (nu + 1) * (nv + 1)

        def ix(s, i, j):
            return s * N + i * (nv + 1) + j

        faces = []
        for s in (0, 1):
            for i in range(nu):
                for j in range(nv):
                    faces.append((ix(s, i, j), ix(s, i + 1, j), ix(s, i + 1, j + 1), ix(s, i, j + 1)))
        for i in range(nu):
            faces.append((ix(0, i, 0), ix(0, i + 1, 0), ix(1, i + 1, 0), ix(1, i, 0)))
            faces.append((ix(0, i, nv), ix(0, i + 1, nv), ix(1, i + 1, nv), ix(1, i, nv)))
        for j in range(nv):
            faces.append((ix(0, 0, j), ix(0, 0, j + 1), ix(1, 0, j + 1), ix(1, 0, j)))
            faces.append((ix(0, nu, j), ix(0, nu, j + 1), ix(1, nu, j + 1), ix(1, nu, j)))
        self.add(verts, faces, m)

    def disc_x(self, x, y, z, rings, ms, n=12):
        """Lathe around an axis parallel to X starting at (x, y, z); rings are (radius, outward distance)."""
        with self.at(Tr(x, y, z) @ Ry(90)):
            self.lathe_z(rings, ms, n=n)

    def disc_front(self, x, y, z, rings, ms, n=16, tilt=0.0, yaw=0.0):
        """Lathe pointing forward (-Y); rings are (radius, forward distance)."""
        with self.at(Tr(x, y, z) @ Rz(yaw) @ Rx(90 + tilt)):
            self.lathe_z(rings, ms, n=n)


# direction helpers for shell panels (front is -Y)
def lonlat(lon, lat):
    lo, la = radians(lon), radians(lat)
    return (sin(lo) * cos(la), -cos(lo) * cos(la), sin(la))


def over_top(phi, theta):
    """phi: sideways lean from the top towards +X, theta: pitch from the top towards the front."""
    p, t = radians(phi), radians(theta)
    return (sin(p), -sin(t) * cos(p), cos(t) * cos(p))


def squircle(u, v, k=0.75):
    """Map the unit square (-1..1) towards a disc so panel corners come out rounded."""
    return (lerp(u, u * sqrt(1 - v * v / 2), k), lerp(v, v * sqrt(1 - u * u / 2), k))


# ------------------------------------------------------------------ shared body
BASE = dict(
    chest_z=(0.62, 0.99), chest_w=(0.27, 0.19), chest_d=(0.17, 0.13),
    waist_z=(0.53, 0.64), waist_w=0.13, waist_d=0.10,
    pelvis_z=(0.40, 0.56), pelvis_w=0.20, pelvis_d=0.13,
    neck_top=1.05, neck_w=0.085,
    hip=(0.12, 0.46), foot_x=0.20, ankle_z=0.15, yaw=12, knee=0.46,
    thigh=(0.085, 0.09), shin_top=(0.095, 0.10), shin_bot=(0.135, 0.14),
    boot=(0.13, 0.42, 0.15),
    shoulder=(0.35, 0.90), arm_out=17, arm_fwd=3, upper=0.20, upper_w=0.062, bend=16,
    fore=0.24, fore_top=0.075, fore_bot=0.105, fist=0.17,
    pad=(0.12, 0.125, 0.16),
    m_chest=MAIN, m_pec=MAIN, m_abs=SECOND, m_pack=SECOND, m_collar=SECOND, m_pelvis=FRAME, m_cod=MAIN,
    m_hip=SECOND, m_thigh=FRAME, m_thigh_panel=MAIN, m_knee=SECOND, m_shin=MAIN, m_shin_trim=SECOND,
    m_boot=MAIN, m_toe=MAIN, m_sole=FRAME, m_pad=MAIN, m_pad_trim=SECOND, m_upper=FRAME, m_fore=MAIN,
    m_fore_panel=SECOND, m_cuff=SECOND, m_fist=FRAME, m_finger=SECOND, cuff_side=0,
)


def body(b, P):
    # ---------------------------------------------------------------- torso
    z0, z1 = P["chest_z"]
    wt, wb = P["chest_w"]
    dt, db = P["chest_d"]
    zm = lerp(z0, z1, 0.58)
    chest = [(z0, wb, db), (zm, wt, dt), (z1, wt * 0.8, dt * 0.82)]
    b.S = 1
    b.stack(chest, P["m_chest"])

    def yf(z):
        for a, c in zip(chest, chest[1:]):
            if a[0] - 1e-6 <= z <= c[0] + 1e-6:
                return -lerp(a[2], c[2], (z - a[0]) / (c[0] - a[0]))
        return -dt

    def fplate(pts, t, m, inset=0.03):
        b.prism([(x, yf(z) + inset, z) for x, z in pts], [(x, yf(z) - t, z) for x, z in pts], m)

    # upper chest plate, chest light in a black bezel, abdomen plate
    fplate([(-wt * 0.62, zm + 0.012), (wt * 0.62, zm + 0.012), (wt * 0.5, z1 - 0.03), (-wt * 0.5, z1 - 0.03)], 0.02, P["m_pec"])
    zl = lerp(zm, z1, 0.52)
    lw, lh = wt * 0.27, (z1 - zm) * 0.2
    fplate([(-lw * 0.8, zl - lh - 0.012), (lw * 0.8, zl - lh - 0.012), (lw + 0.016, zl + lh + 0.012), (-lw - 0.016, zl + lh + 0.012)], 0.027, BLACK)
    fplate([(-lw * 0.72, zl - lh), (lw * 0.72, zl - lh), (lw, zl + lh), (-lw, zl + lh)], 0.036, GLOW)
    fplate([(-wb * 0.5, z0 + 0.02), (wb * 0.5, z0 + 0.02), (wt * 0.56, zm - 0.014), (-wt * 0.56, zm - 0.014)], 0.018, P["m_abs"])
    fplate([(-wb * 0.2, z0 + 0.035), (wb * 0.2, z0 + 0.035), (wt * 0.24, zm - 0.04), (-wt * 0.24, zm - 0.04)], 0.03, BLACK)
    # back pack
    b.stack([(lerp(z0, z1, 0.22), wt * 0.5, 0.05, dt * 0.95), (lerp(z0, z1, 0.86), wt * 0.62, 0.065, dt * 0.9)], P["m_pack"])
    # collar and neck
    b.stack([(z1 - 0.01, wt * 0.52, dt * 0.62), (z1 + 0.028, wt * 0.42, dt * 0.52)], P["m_collar"])
    nw = P["neck_w"]
    b.stack([(z1, nw * 1.25, nw * 1.25), (P["neck_top"], nw, nw)], FRAME)
    # waist with a black belt
    wz0, wz1 = P["waist_z"]
    ww, wd = P["waist_w"], P["waist_d"]
    wm = (wz0 + wz1) / 2
    b.stack([(wz0, ww, wd), (wm, ww * 0.86, wd * 0.9), (wz1, ww, wd)], FRAME)
    b.stack([(wm - 0.014, ww * 0.97, wd * 1.0), (wm + 0.014, ww * 0.97, wd * 1.0)], BLACK)
    # pelvis with front plate
    pz0, pz1 = P["pelvis_z"]
    pw, pd = P["pelvis_w"], P["pelvis_d"]
    pm = lerp(pz0, pz1, 0.5)
    b.stack([(pz0, pw * 0.5, pd * 0.8), (pm, pw, pd), (pz1, pw * 0.88, pd * 0.95)], P["m_pelvis"])
    b.prism([(-pw * 0.26, -pd + 0.03, pz0 - 0.015), (pw * 0.26, -pd + 0.03, pz0 - 0.015), (pw * 0.42, -pd + 0.03, pz1 - 0.015), (-pw * 0.42, -pd + 0.03, pz1 - 0.015)],
            [(-pw * 0.24, -pd * 0.85 - 0.03, pz0 - 0.01), (pw * 0.24, -pd * 0.85 - 0.03, pz0 - 0.01), (pw * 0.4, -pd - 0.022, pz1 - 0.02), (-pw * 0.4, -pd - 0.022, pz1 - 0.02)], P["m_cod"])

    for S in (1, -1):
        b.S = S
        # hip skirt plate
        b.stack([(pm - 0.05, 0.035, pd * 0.62, 0, pw * 0.97), (pz1 - 0.01, 0.04, pd * 0.7, 0, pw * 0.9)], P["m_hip"])

        # ------------------------------------------------------------ leg
        hx, hz = P["hip"]
        fx, az = P["foot_x"], P["ankle_z"]
        ang = degrees(atan2(fx - hx, hz - az))
        L = sqrt((fx - hx) ** 2 + (hz - az) ** 2)
        kz = -L * P["knee"]
        tw, td = P["thigh"]
        s0w, s0d = P["shin_top"]
        s1w, s1d = P["shin_bot"]
        with b.at(Tr(hx, 0, hz) @ Ry(-ang)):
            b.ball((0, 0, 0), tw * 1.12, BLACK, n=8, k=4)
            b.stack([(kz, tw * 0.8, td * 0.8), (-0.02, tw, td)], P["m_thigh"])
            b.stack([(kz + 0.035, tw * 0.74, td * 0.5, -td * 0.52, tw * 0.22), (-0.07, tw * 0.9, td * 0.55, -td * 0.55, tw * 0.22)], P["m_thigh_panel"])
            b.disc_x(-tw * 0.92, 0, kz, [(tw * 0.8, 0), (tw * 0.8, tw * 1.84)], [BLACK], n=10)
            b.stack([(kz - 0.045, tw * 0.62, 0.03, -td * 0.95), (kz + 0.05, tw * 0.5, 0.03, -td * 0.9)], P["m_knee"])
            b.stack([(-L + 0.01, s1w, s1d, 0.012), (lerp(kz, -L, 0.45), lerp(s0w, s1w, 0.7), lerp(s0d, s1d, 0.7), 0.006), (kz - 0.03, s0w, s0d)], P["m_shin"])
            b.stack([(-L + 0.03, s1w * 0.5, 0.03, -s1d * 0.86), (lerp(kz, -L, 0.4), s0w * 0.5, 0.03, -lerp(s0d, s1d, 0.6) * 0.88)], P["m_shin_trim"])
        # boot
        bw, bl, bh = P["boot"]
        yo = -bl * 0.2
        with b.at(Tr(fx, 0, 0) @ Rz(P["yaw"])):
            b.stack([(0, bw, bl * 0.5, yo), (0.05, bw, bl * 0.5, yo)], P["m_sole"])
            b.stack([(0.045, bw * 0.9, bl * 0.47, yo), (0.045 + bh * 0.5, bw * 0.86, bl * 0.42, yo + 0.012), (0.05 + bh, bw * 0.74, bl * 0.27, yo + bl * 0.19)], P["m_boot"])
            b.stack([(0.047, bw * 0.78, bl * 0.14, yo - bl * 0.345), (0.05 + bh * 0.62, bw * 0.66, bl * 0.11, yo - bl * 0.3)], P["m_toe"])
            b.stack([(0.05 + bh - 0.01, bw * 0.66, bl * 0.24, yo + bl * 0.2), (0.05 + bh + 0.03, bw * 0.6, bl * 0.21, yo + bl * 0.2)], BLACK)
            b.box(-bw * 0.5, bw * 0.5, yo + bl * 0.44, yo + bl * 0.5, 0.06, 0.05 + bh * 0.6, P["m_shin_trim"])

        # ------------------------------------------------------------ arm
        sx, sz = P["shoulder"]
        ua, uw = P["upper"], P["upper_w"]
        fa, f0, f1, fs = P["fore"], P["fore_top"], P["fore_bot"], P["fist"]
        pw_, pd_, ph_ = P["pad"]
        with b.at(Tr(sx, 0, sz) @ Ry(-P["arm_out"]) @ Rx(-P["arm_fwd"])):
            b.ball((0, 0, 0), uw * 1.35, BLACK, n=8, k=4)
            b.stack([(-ua, uw * 0.9, uw * 0.9), (-0.02, uw, uw)], P["m_upper"])
            # shoulder pad: chunky cap over the joint with a trim strip on the outside
            with b.at(Tr(0.012, 0, 0.0) @ Ry(-12)):
                b.stack([(-ph_ * 0.62, pw_ * 0.82, pd_ * 0.9, 0, 0.02), (ph_ * 0.05, pw_, pd_, 0, 0.012), (ph_ * 0.38, pw_ * 0.72, pd_ * 0.76, 0, -0.01)], P["m_pad"])
                b.stack([(-ph_ * 0.5, 0.022, pd_ * 0.5, 0, pw_ * 0.86 + 0.012), (-ph_ * 0.08, 0.022, pd_ * 0.6, 0, pw_ + 0.004)], P["m_pad_trim"])
            b.ball((0, 0, -ua), uw * 1.15, BLACK, n=8, k=4)
            with b.at(Tr(0, 0, -ua) @ Rx(-P["bend"]) @ Ry(7)):
                b.stack([(-fa, f1, f1), (-fa * 0.45, lerp(f0, f1, 0.8), lerp(f0, f1, 0.8)), (-0.035, f0, f0)], P["m_fore"])
                b.stack([(-fa + 0.03, 0.025, f1 * 0.62, 0, f1 * 0.92), (-fa * 0.4, 0.025, f0 * 0.7, 0, lerp(f0, f1, 0.75) * 0.92)], P["m_fore_panel"])
                cuff = P["m_cuff"] if (P["cuff_side"] == 0 or P["cuff_side"] == S) else P["m_fore"]
                b.stack([(-fa - 0.012, f1 * 1.06, f1 * 1.06), (-fa + 0.035, f1 * 1.06, f1 * 1.06)], cuff)
                b.stack([(-fa - 0.04, f1 * 0.62, f1 * 0.62), (-fa, f1 * 0.62, f1 * 0.62)], BLACK)
                # fist
                zf = -fa - 0.03
                b.stack([(zf - fs, fs * 0.38, fs * 0.42), (zf - fs * 0.72, fs * 0.48, fs * 0.52), (zf - fs * 0.22, fs * 0.48, fs * 0.52), (zf, fs * 0.36, fs * 0.4)], P["m_fist"])
                b.stack([(zf - fs * 0.93, fs * 0.4, 0.03, -fs * 0.5), (zf - fs * 0.36, fs * 0.42, 0.03, -fs * 0.52)], P["m_finger"])
                for g in (0.64,):
                    b.box(-fs * 0.43, fs * 0.43, -fs * 0.52 - 0.036, -fs * 0.52, zf - fs * g - 0.007, zf - fs * g + 0.007, BLACK)
                b.stack([(zf - fs * 0.62, 0.03, fs * 0.2, -fs * 0.4, -fs * 0.5), (zf - fs * 0.2, 0.03, fs * 0.17, -fs * 0.3, -fs * 0.5)], P["m_finger"])
    b.S = 1


# ------------------------------------------------------------------ Bolt
def build_bolt():
    p = "PilotBolt_"
    mats = [
        material(p + "Dark", (0.035, 0.037, 0.046), rough=0.6, metal=0.2),
        material(p + "Black", (0.008, 0.008, 0.01), rough=0.8),
        material(p + "Yellow", (0.9, 0.4, 0.01), rough=0.45),
        material(p + "White", (0.8, 0.8, 0.77), rough=0.4),
        material(p + "Glow", (0.0, 0.2, 0.9), emit=(0.0, 0.22, 1.0), strength=2.0),
        material(p + "Grey", (0.095, 0.1, 0.115), rough=0.55, metal=0.25),
        material(p + "Lens", (0.006, 0.02, 0.1), rough=0.12, metal=0.5),
        material(p + "GlowCore", (0.2, 0.6, 1.0), emit=(0.15, 0.6, 1.0), strength=2.2),
    ]
    LENS, CORE = X1, X2
    b = PB(mats, chamfer=0.32)
    P = dict(BASE)
    P.update(m_cuff=ACC, cuff_side=-1, m_knee=SECOND, m_shin_trim=FRAME, m_abs=SECOND, m_pec=MAIN, m_cod=SECOND,
             m_pad_trim=FRAME, m_fore_panel=FRAME, m_finger=SECOND, m_toe=MAIN, m_hip=FRAME, m_pack=FRAME,
             m_collar=FRAME)
    body(b, P)

    # big round head: white face at the front, dark shell, yellow panels
    c, r = (0.0, -0.02, 1.38), (0.41, 0.38, 0.36)
    b.ball(c, r, lambda i, j: ACC if i <= 2 else FRAME, n=20, k=10, axis="Y")
    # black seam between face and shell
    b.shell(c, r, lambda u, v: (cos(2 * pi * u) * sin(radians(lerp(55, 60, v))), -cos(radians(lerp(55, 60, v))), sin(2 * pi * u) * sin(radians(lerp(55, 60, v)))), 20, 1, 0.004, BLACK)
    for S in (1, -1):
        b.S = S
        # yellow shell panels: upper side and lower cheek
        b.shell(c, r, lambda u, v: over_top(lerp(14, 58, u), lerp(34, -52, v)), 4, 5, 0.022, MAIN)
        b.shell(c, r, lambda u, v: over_top(lerp(118, 150, u), lerp(-30, 38, v)), 3, 4, 0.02, MAIN)
        b.shell(c, r, lambda u, v: over_top(lerp(3, 10, u), lerp(30, -60, v)), 1, 5, 0.012, SECOND)
        # ear caps with a blue light
        b.disc_x(r[0] * 0.9, c[1] + 0.02, c[2] - 0.01,
                 [(0.19, 0), (0.19, 0.075), (0.15, 0.105), (0.105, 0.105), (0.105, 0.085), (0.075, 0.085), (0.075, 0.1), (0.04, 0.11)],
                 [MAIN, MAIN, MAIN, BLACK, BLACK, GLOW, GLOW], n=14)
    # antenna fin on the robot's right ear
    b.S = 1
    with b.at(Tr(-r[0] * 0.9 - 0.03, c[1] + 0.03, c[2] + 0.13) @ Ry(-9)):
        b.plate_x([(-0.08, 0.0), (0.1, 0.0), (0.085, 0.13), (0.06, 0.3), (0.025, 0.31), (-0.06, 0.12)], -0.028, 0.028, MAIN)
        b.box(-0.03, 0.03, -0.085, 0.1, -0.03, 0.03, FRAME)
    # the eye: black bezel, dark lens ring, glowing iris and bright core
    ey = c[1] - r[1] * 0.73
    b.disc_front(0, ey, c[2] - 0.005,
                 [(0.215, 0.0), (0.215, 0.09), (0.185, 0.115), (0.172, 0.115), (0.158, 0.095), (0.125, 0.1), (0.07, 0.113), (0.035, 0.12)],
                 [BLACK, BLACK, BLACK, LENS, LENS, GLOW, CORE], n=20)
    return b.finish("PilotBolt", "Pilots", (-3, -9, 0), bevel=0.009, angle=50)


# ------------------------------------------------------------------ Nova
def build_nova():
    p = "PilotNova_"
    mats = [
        material(p + "Matte", (0.02, 0.021, 0.026), rough=0.75, metal=0.1),
        material(p + "Black", (0.006, 0.006, 0.008), rough=0.8),
        material(p + "Gunmetal", (0.11, 0.115, 0.135), rough=0.45, metal=0.4),
        material(p + "Red", (0.6, 0.018, 0.03), rough=0.4, metal=0.1),
        material(p + "Glow", (0.0, 0.3, 1.0), emit=(0.0, 0.3, 1.0), strength=2.0),
        material(p + "Steel", (0.17, 0.18, 0.2), rough=0.4, metal=0.5),
        material(p + "VisorCore", (0.2, 0.6, 1.0), emit=(0.15, 0.6, 1.0), strength=2.2),
    ]
    CORE = X1
    b = PB(mats, chamfer=0.24)
    P = dict(BASE)
    P.update(
        chest_z=(1.02, 1.47), chest_w=(0.31, 0.2), chest_d=(0.19, 0.135),
        waist_z=(0.93, 1.06), waist_w=0.135, waist_d=0.1,
        pelvis_z=(0.79, 0.96), pelvis_w=0.2, pelvis_d=0.125,
        neck_top=1.55, neck_w=0.08,
        hip=(0.12, 0.85), foot_x=0.2, ankle_z=0.17, yaw=10, knee=0.45,
        thigh=(0.085, 0.09), shin_top=(0.085, 0.09), shin_bot=(0.115, 0.125),
        boot=(0.125, 0.44, 0.16),
        shoulder=(0.39, 1.38), arm_out=13, arm_fwd=3, upper=0.3, upper_w=0.062, bend=14,
        fore=0.32, fore_top=0.07, fore_bot=0.098, fist=0.17,
        pad=(0.125, 0.13, 0.19),
        m_chest=MAIN, m_pec=FRAME, m_abs=SECOND, m_pack=FRAME, m_collar=ACC, m_cod=ACC, m_hip=MAIN,
        m_thigh_panel=MAIN, m_knee=ACC, m_shin=MAIN, m_shin_trim=ACC, m_boot=MAIN, m_toe=ACC, m_sole=FRAME,
        m_pad=ACC, m_pad_trim=MAIN, m_fore=MAIN, m_fore_panel=ACC, m_cuff=FRAME, m_fist=FRAME, m_finger=MAIN,
    )
    body(b, P)

    # helmet
    c, r = (0.0, 0.0, 1.835), (0.345, 0.36, 0.335)
    b.ball(c, r, lambda i, j: FRAME, n=16, k=8)
    # jaw guard
    b.shell(c, r, lambda u, v: lonlat(lerp(-58, 58, u), lerp(-62, -20 - 8 * abs(2 * u - 1), v)), 6, 3, 0.022, MAIN)
    b.shell(c, r, lambda u, v: lonlat(lerp(-12, 12, u), lerp(-66, -24, v)), 2, 3, 0.034, SECOND)
    # visor recess and glowing chevron visor
    b.shell(c, r, lambda u, v: lonlat(lerp(-78, 78, u), lerp(-21, 17, v)), 10, 2, 0.008, BLACK)

    def visor(u, v, grow=0.0):
        k = 1 - abs(2 * u - 1)
        return lonlat(lerp(-62 - grow, 62 + grow, u), lerp(-5 - 10 * k - grow * 0.4, 11 - 3 * k + grow * 0.4, v))

    b.shell(c, r, visor, 8, 2, 0.02, GLOW)
    b.shell(c, r, lambda u, v: lonlat(lerp(-40, 40, u), lerp(-3 - 8 * (1 - abs(2 * u - 1)), 5 - 3 * (1 - abs(2 * u - 1)), v)), 6, 1, 0.026, CORE)
    # brow, crest and side stripes
    b.shell(c, r, lambda u, v: lonlat(lerp(-74, 74, u), lerp(17, 31, v)), 8, 1, 0.034, MAIN)
    b.shell(c, r, lambda u, v: over_top(lerp(-13, 13, u), lerp(64, -118, v)), 2, 12, 0.055, ACC)
    for S in (1, -1):
        b.S = S
        b.shell(c, r, lambda u, v: over_top(lerp(19, 34, u), lerp(52, -95, v)), 1, 9, 0.024, SECOND)
        b.shell(c, r, lambda u, v: over_top(lerp(42, 70, u), lerp(20, -80, v)), 2, 6, 0.018, MAIN)
        b.disc_x(r[0] * 0.9, 0.03, c[2] - 0.02,
                 [(0.15, 0), (0.15, 0.065), (0.115, 0.095), (0.07, 0.095), (0.07, 0.075), (0.035, 0.075)],
                 [ACC, ACC, ACC, BLACK, FRAME], n=12)
        b.box(r[0] * 0.9 + 0.02, r[0] * 0.9 + 0.075, -0.035, 0.085, c[2] - 0.2, c[2] - 0.1, ACC)
    b.S = 1
    return b.finish("PilotNova", "Pilots", (0, -9, 0), bevel=0.009, angle=50)


# ------------------------------------------------------------------ Zuri
def build_zuri():
    p = "PilotZuri_"
    mats = [
        material(p + "Dark", (0.035, 0.04, 0.05), rough=0.6, metal=0.2),
        material(p + "Black", (0.008, 0.008, 0.01), rough=0.8),
        material(p + "White", (0.8, 0.82, 0.82), rough=0.4),
        material(p + "Teal", (0.0, 0.3, 0.33), rough=0.4),
        material(p + "Glow", (0.0, 0.7, 0.9), emit=(0.0, 0.65, 1.0), strength=2.0),
        material(p + "TealLight", (0.03, 0.5, 0.5), rough=0.4),
        material(p + "Face", (0.008, 0.012, 0.025), rough=0.15, metal=0.4),
    ]
    FACE = X1
    b = PB(mats, round_n=8)
    P = dict(BASE)
    P.update(
        chest_z=(0.56, 0.9), chest_w=(0.25, 0.2), chest_d=(0.17, 0.14),
        waist_z=(0.48, 0.58), waist_w=0.14, waist_d=0.11,
        pelvis_z=(0.36, 0.51), pelvis_w=0.2, pelvis_d=0.135,
        neck_top=0.96, neck_w=0.085,
        hip=(0.12, 0.42), foot_x=0.2, ankle_z=0.14, yaw=14, knee=0.46,
        thigh=(0.09, 0.095), shin_top=(0.1, 0.105), shin_bot=(0.13, 0.135),
        boot=(0.135, 0.4, 0.14),
        shoulder=(0.33, 0.81), arm_out=19, arm_fwd=3, upper=0.18, upper_w=0.062, bend=16,
        fore=0.21, fore_top=0.08, fore_bot=0.105, fist=0.16,
        pad=(0.115, 0.12, 0.15),
        m_chest=MAIN, m_pec=MAIN, m_abs=ACC, m_pack=ACC, m_collar=ACC, m_cod=ACC, m_hip=MAIN,
        m_thigh_panel=MAIN, m_knee=ACC, m_shin=MAIN, m_shin_trim=ACC, m_boot=MAIN, m_toe=ACC, m_sole=FRAME,
        m_pad=MAIN, m_pad_trim=ACC, m_fore=MAIN, m_fore_panel=ACC, m_cuff=ACC, m_fist=FRAME, m_finger=FRAME,
    )
    body(b, P)

    # wide rounded head
    c, r = (0.0, 0.0, 1.21), (0.43, 0.33, 0.29)
    b.ball(c, r, MAIN, n=16, k=8)

    def face(u, v, lon=60, lat=27, k=0.6):
        x, y = squircle(2 * u - 1, 2 * v - 1, k)
        return lonlat(x * lon, y * lat - 1)

    b.shell(c, r, lambda u, v: face(u, v, 66, 32, 0.55), 10, 6, 0.01, SECOND)
    b.shell(c, r, face, 10, 6, 0.021, FACE)
    # teal cap on top
    b.shell(c, r, lambda u, v: over_top(lerp(-32, 32, u), lerp(38, -55, v)), 4, 5, 0.02, ACC)
    for S in (1, -1):
        b.S = S
        # glowing oval eyes
        def eye(u, v):
            x, y = squircle(2 * u - 1, 2 * v - 1, 1.0)
            return lonlat(21 + x * 8.5, y * 13.5 - 1)
        b.shell(c, r, eye, 4, 4, 0.034, GLOW)
        # ear caps
        b.disc_x(r[0] * 0.92, 0.01, c[2] - 0.01,
                 [(0.16, 0), (0.16, 0.06), (0.125, 0.085), (0.08, 0.085), (0.08, 0.07), (0.045, 0.07)],
                 [ACC, ACC, ACC, BLACK, MAIN], n=14)
        # antenna: cone base, thin stalk, glowing ball
        ax, az = r[0] * sin(radians(34)) * 0.96, c[2] + r[2] * cos(radians(34)) * 0.96
        with b.at(Tr(ax, 0.0, az) @ Ry(24)):
            b.lathe_z([(0.05, -0.02), (0.045, 0.03), (0.02, 0.06)], [FRAME, FRAME], n=8)
            b.lathe_z([(0.013, 0.05), (0.011, 0.21)], [FRAME], n=6)
            b.ball((0, 0, 0.235), 0.048, GLOW, n=8, k=4)
    b.S = 1
    return b.finish("PilotZuri", "Pilots", (3, -9, 0), bevel=0.009, angle=50)


def _stats(ob, tris):
    zs = [v.co.z for v in ob.data.vertices]
    return {"tris": tris, "height": round(max(zs) - min(zs), 3), "min_z": round(min(zs), 4),
            "dims": [round(d, 3) for d in ob.dimensions], "materials": len(ob.data.materials)}


result = {}
for _name, _fn in (("PilotBolt", build_bolt), ("PilotNova", build_nova), ("PilotZuri", build_zuri)):
    _ob, _tris = _fn()
    _ob.data.name = _name
    result[_name] = _stats(_ob, _tris)
