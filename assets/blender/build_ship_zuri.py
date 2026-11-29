"""Builds "Zuri's ship": a smooth white and teal fighter with forward-curving crescent wings.

Run inside Blender (via the MCP connector). Orientation: nose along -Y, up +Z.
Replaces any existing object named "ShipZuri" in the collection "PlayerShips".
"""
import sys
import bpy, bmesh
from math import cos, sin, pi, radians, tan, sqrt, floor

_d = "/Users/antonfenske/GitHub/europa-hack/assets/blender"
if _d not in sys.path:
    sys.path.insert(0, _d)
from meshkit import Builder, material, lerp

mats = [
    material("Zuri_White", (0.74, 0.77, 0.80), rough=0.42, metal=0.1),
    material("Zuri_Teal", (0.0, 0.2, 0.25), rough=0.42, metal=0.15),
    material("Zuri_Dark", (0.05, 0.075, 0.095), rough=0.55, metal=0.3),
    material("Zuri_Black", (0.008, 0.01, 0.012), rough=0.8),
    material("Zuri_Canopy", (0.012, 0.03, 0.06), rough=0.07, metal=0.65),
    material("Zuri_Glow", (0.0, 0.4, 0.55), emit=(0.0, 0.8, 1.0), strength=1.6),
    material("Zuri_Engine", (0.06, 0.09, 0.12), rough=0.38, metal=0.5),
]
WHITE, TEAL, DARK, BLACK, CANOPY, GLOW, ENGINE = range(7)

b = Builder(mats)
sk = Builder(mats)  # thin raised panels: kept out of the bevel to save triangles


def sgn(v):
    return (v > 0) - (v < 0)


def norm(v):
    l = sqrt(sum(c * c for c in v)) or 1.0
    return tuple(c / l for c in v)


def skin(inner, outer, m):
    """Raised panel from a grid of surface points (rows x cols): top grid plus rim walls sunk into the surface."""
    R, C = len(outer), len(outer[0])
    verts = [p for row in outer for p in row]
    faces = [(r * C + c, r * C + c + 1, (r + 1) * C + c + 1, (r + 1) * C + c)
             for r in range(R - 1) for c in range(C - 1)]
    per = ([(0, c) for c in range(C)] + [(r, C - 1) for r in range(1, R)]
           + [(R - 1, c) for c in range(C - 2, -1, -1)] + [(r, 0) for r in range(R - 2, 0, -1)])
    o, n = len(verts), len(per)
    verts += [inner[r][c] for r, c in per]
    for i, (r, c) in enumerate(per):
        r2, c2 = per[(i + 1) % n]
        faces.append((r * C + c, r2 * C + c2, o + (i + 1) % n, o + i))
    sk.add(verts, faces, m)


class Body:
    """Rounded (superellipse) hull lofted through sections (y, half_width, z_bottom, z_top).

    Angles are degrees from straight up, positive towards +x. Ring vertices sit at 11.25 + 22.5k,
    so the top and bottom are flat faces.
    """

    def __init__(self, secs, xo=0.0, n=16, p=2.5):
        self.secs, self.xo, self.n, self.p = secs, xo, n, p
        self.step = 360.0 / n

    def at(self, y):
        s = self.secs
        if y <= s[0][0]:
            return s[0][1:]
        for a, c in zip(s, s[1:]):
            if a[0] <= y <= c[0]:
                t = (y - a[0]) / (c[0] - a[0])
                return tuple(lerp(a[i], c[i], t) for i in (1, 2, 3))
        return s[-1][1:]

    def ring(self, y, grow=0.0):
        w, zb, zt = self.at(y)
        zc, hz, e = (zt + zb) / 2, (zt - zb) / 2 + grow, 2.0 / self.p
        w += grow
        out = []
        for k in range(self.n):
            th = radians((k + 0.5) * self.step)
            sx, cz = sin(th), cos(th)
            out.append((self.xo + w * sgn(sx) * abs(sx) ** e, y, zc + hz * sgn(cz) * abs(cz) ** e))
        return out

    def pt(self, y, a, off=0.0):
        ring = self.ring(y)
        f = a / self.step - 0.5
        i0 = floor(f + 1e-9)
        t = f - i0
        p0, p1 = ring[i0 % self.n], ring[(i0 + 1) % self.n]
        p = tuple(lerp(p0[i], p1[i], t) for i in range(3))
        if off:
            w, zb, zt = self.at(y)
            nx, nz = norm((p[0] - self.xo, p[2] - (zt + zb) / 2))
            p = (p[0] + nx * off, p[1], p[2] + nz * off)
        return p

    def loft(self, matfn, caps=(None, None)):
        n = self.n
        ys = [s[0] for s in self.secs]
        for i in range(len(ys) - 1):
            ms = []
            for j in range(n):
                a = (j + 1) * self.step
                ms.append(matfn(i, a - 360 if a > 180 else a))
            b.add(self.ring(ys[i]) + self.ring(ys[i + 1]),
                  [(j, (j + 1) % n, n + (j + 1) % n, n + j) for j in range(n)], ms)
        b.add(self.ring(ys[0]), [tuple(range(n))], caps[0] if caps[0] is not None else matfn(0, 0))
        b.add(self.ring(ys[-1]), [tuple(range(n))], caps[1] if caps[1] is not None else matfn(len(ys) - 2, 0))

    def patch(self, y0, y1, a0, a1, m, out=0.012, emb=0.012):
        ys = [y0] + [s[0] for s in self.secs if y0 + 1e-6 < s[0] < y1 - 1e-6] + [y1]
        k0 = floor((a0 - self.step / 2) / self.step + 1e-6) + 1
        angs = [a0]
        k = k0
        while self.step / 2 + k * self.step < a1 - 1e-6:
            angs.append(self.step / 2 + k * self.step)
            k += 1
        angs.append(a1)
        angs = [a for i, a in enumerate(angs) if i == 0 or a - angs[i - 1] > 1e-6]
        skin([[self.pt(y, a, -emb) for a in angs] for y in ys],
             [[self.pt(y, a, out) for a in angs] for y in ys], m)


def hull_mat(i, a):
    a = abs(a)
    return WHITE if a < 80 else (TEAL if a < 125 else DARK)


# ---------------------------------------------------------------- fuselage
HULL = Body([(-1.55, 0.085, -0.075, 0.005), (-1.44, 0.13, -0.105, 0.045), (-1.2, 0.205, -0.15, 0.105),
             (-0.85, 0.28, -0.19, 0.165), (-0.4, 0.335, -0.21, 0.215), (0.1, 0.36, -0.21, 0.245),
             (0.6, 0.33, -0.19, 0.245), (0.95, 0.265, -0.14, 0.215), (1.12, 0.17, -0.07, 0.165)])
HULL.loft(hull_mat, caps=(DARK, DARK))

# nose intake mouth
b.box(-0.06, 0.06, -1.556, -1.52, -0.058, -0.012, BLACK)
b.box(-0.075, 0.075, -1.552, -1.53, -0.066, -0.004, WHITE)
# teal nose cap, raised, with a black seam behind it and a white chin strip
HULL.patch(-1.535, -1.19, -68, 68, TEAL, out=0.014)
HULL.patch(-1.175, -1.155, -100, 100, BLACK, out=0.003)
HULL.patch(-1.42, -1.25, -11, 11, WHITE, out=0.024)
# tail plate between the engines
b.box(-0.12, 0.12, 1.1, 1.135, -0.03, 0.12, BLACK)
b.box(-0.09, 0.09, 1.13, 1.15, 0.0, 0.09, ENGINE)
b.box(-0.06, 0.06, 1.148, 1.156, 0.025, 0.065, GLOW)

# canopy frame and bubble
CAN = [(-1.14, 0.05, 0.07, 0.12), (-1.0, 0.145, 0.09, 0.235), (-0.78, 0.215, 0.11, 0.36),
       (-0.5, 0.25, 0.13, 0.445), (-0.2, 0.25, 0.15, 0.475), (0.05, 0.215, 0.17, 0.44),
       (0.25, 0.15, 0.19, 0.355), (0.36, 0.07, 0.2, 0.275)]
FRAME = Body([(-1.19, 0.07, 0.06, 0.115), (-1.0, 0.185, 0.07, 0.185), (-0.78, 0.255, 0.09, 0.245),
              (-0.5, 0.29, 0.1, 0.29), (-0.2, 0.29, 0.1, 0.315), (0.05, 0.255, 0.1, 0.33),
              (0.25, 0.19, 0.1, 0.32), (0.42, 0.1, 0.1, 0.28)], p=2.3)
FRAME.loft(lambda i, a: WHITE)
CANOPY_B = Body(CAN, p=2.2)
CANOPY_B.loft(lambda i, a: CANOPY)
# thin frame hoop over the glass
CANOPY_B.patch(-0.215, -0.185, -78, 78, WHITE, out=0.008, emb=0.004)

# dorsal spine behind the canopy
b.loft([(0.3, 0.1, 0.2, 0.3), (0.45, 0.135, 0.2, 0.33), (0.9, 0.125, 0.18, 0.3), (1.08, 0.08, 0.12, 0.22)], TEAL)
b.box(-0.045, 0.045, 0.4, 0.98, 0.3, 0.342, WHITE)
b.box(-0.03, 0.03, 0.5, 0.62, 0.34, 0.35, BLACK)
b.box(-0.03, 0.03, 0.66, 0.78, 0.335, 0.346, BLACK)
b.box(-0.02, 0.02, 0.84, 0.94, 0.33, 0.345, GLOW)
# belly keel
b.loft([(-0.9, 0.08, -0.235, -0.15), (-0.5, 0.17, -0.265, -0.16), (0.7, 0.17, -0.265, -0.16),
        (0.95, 0.1, -0.22, -0.12)], DARK)

for S in (1, -1):
    b.S = sk.S = S
    # white band sweeping along the side under the canopy, light strips, intake recess
    HULL.patch(-1.13, -0.42, 80, 101, WHITE, out=0.01)
    HULL.patch(-1.08, -0.84, 86, 97, GLOW, out=0.018)
    HULL.patch(-0.76, -0.5, 86, 97, GLOW, out=0.018)
    HULL.patch(-0.4, -0.38, 60, 128, BLACK, out=0.003)
    HULL.patch(-1.1, -0.45, 106, 124, DARK, out=0.008)
    HULL.patch(-0.95, -0.6, 111, 120, BLACK, out=0.012)
    HULL.patch(-0.34, 0.0, 84, 122, DARK, out=0.01)
    HULL.patch(-0.3, -0.04, 92, 114, BLACK, out=0.014)

    # ------------------------------------------------------------ wing
    LP = [(0.28, -0.34), (0.74, -0.14), (1.10, 0.22), (1.215, -0.82)]
    TP = [(0.28, 0.80), (0.98, 1.02), (1.68, 0.50), (1.25, -0.85)]
    WS = [0.0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.58, 0.66, 0.74, 0.82, 0.89, 0.95, 1.0]
    CL, CT = 0.2, 0.82

    def bez(P, t):
        u = 1 - t
        return tuple(u * u * u * P[0][i] + 3 * u * u * t * P[1][i] + 3 * u * t * t * P[2][i] + t * t * t * P[3][i]
                     for i in (0, 1))

    def wframe(s):
        L, T = bez(LP, s), bez(TP, s)
        ln = sqrt((T[0] - L[0]) ** 2 + (T[1] - L[1]) ** 2)
        u = ((T[0] - L[0]) / ln, (T[1] - L[1]) / ln)
        return L, u, ln, 0.02 - 0.2 * s ** 2.2, lerp(0.09, 0.03, s ** 0.8)

    def wsec(s, hs=1.0, inset=0.0):
        L, u, ln, zc, h = wframe(s)
        h *= hs
        out = []
        for c, z in ((0, zc - 0.1 * h), (CL, zc + h / 2), (CT, zc + h / 2), (1, zc - 0.05 * h),
                     (CT, zc - h / 2), (CL, zc - h / 2)):
            d = inset + c * (ln - 2 * inset)
            out.append((L[0] + u[0] * d, L[1] + u[1] * d, z))
        return out

    def wing_seg(s0, s1, ms, hs=1.0, inset=0.0):
        ss = [s0] + [s for s in WS if s0 + 1e-6 < s < s1 - 1e-6] + [s1]
        for a, c in zip(ss, ss[1:]):
            b.add(wsec(a, hs, inset) + wsec(c, hs, inset),
                  [(j, (j + 1) % 6, 6 + (j + 1) % 6, 6 + j) for j in range(6)], ms)
        b.add(wsec(ss[0], hs, inset), [tuple(range(6))], ms[1])
        b.add(wsec(ss[-1], hs, inset), [tuple(range(6))], ms[1])

    def wtop(s, c, off):
        L, u, ln, zc, h = wframe(s)
        prof = [(0, zc - 0.1 * h), (CL * ln, zc + h / 2), (CT * ln, zc + h / 2), (ln, zc - 0.05 * h)]
        nrm = []
        for (d0, z0), (d1, z1) in zip(prof, prof[1:]):
            nrm.append(norm((-(z1 - z0), d1 - d0)))
        d = c * ln
        if c < CL - 1e-6:
            z, n = lerp(prof[0][1], prof[1][1], c / CL), nrm[0]
        elif c < CL + 1e-6:
            z, n = prof[1][1], norm((nrm[0][0] + nrm[1][0], nrm[0][1] + nrm[1][1]))
        elif c < CT - 1e-6:
            z, n = prof[1][1], nrm[1]
        elif c < CT + 1e-6:
            z, n = prof[2][1], norm((nrm[1][0] + nrm[2][0], nrm[1][1] + nrm[2][1]))
        else:
            z, n = lerp(prof[2][1], prof[3][1], (c - CT) / (1 - CT)), nrm[2]
        d += n[0] * off
        return (L[0] + u[0] * d, L[1] + u[1] * d, z + n[1] * off)

    def wing_patch(s0, s1, c0, c1, m, hh=0.009, emb=0.008):
        f0 = c0 if callable(c0) else (lambda s: c0)
        f1 = c1 if callable(c1) else (lambda s: c1)
        ss = [s0] + [s for s in WS if s0 + 1e-6 < s < s1 - 1e-6] + [s1]
        sm = (s0 + s1) / 2
        brk = [c for c in (CL, CT) if f0(sm) + 1e-6 < c < f1(sm) - 1e-6]

        def cols(s):
            return [f0(s)] + brk + [f1(s)]
        skin([[wtop(s, c, -emb) for c in cols(s)] for s in ss],
             [[wtop(s, c, hh) for c in cols(s)] for s in ss], m)

    WM = [WHITE, WHITE, WHITE, DARK, DARK, DARK]
    TM = [TEAL, TEAL, TEAL, DARK, TEAL, DARK]
    wing_seg(0.0, 0.34, WM)
    wing_seg(0.34, 0.352, [BLACK] * 6, hs=0.7, inset=0.008)
    wing_seg(0.352, 0.66, WM)
    wing_seg(0.66, 0.672, [BLACK] * 6, hs=0.7, inset=0.008)
    wing_seg(0.672, 1.0, TM)
    # teal outer band on the white panels, with a dark inner trim line
    wing_patch(0.06, 0.33, lambda s: lerp(0.62, 0.5, s / 0.33), 0.82, TEAL)
    wing_patch(0.362, 0.65, lambda s: lerp(0.5, 0.3, (s - 0.36) / 0.3), 0.82, TEAL)
    wing_patch(0.06, 0.33, 0.83, 0.985, TEAL, hh=0.006)
    wing_patch(0.362, 0.65, 0.83, 0.985, TEAL, hh=0.006)
    # root fairing panel and vent
    wing_patch(0.1, 0.3, 0.24, 0.42, DARK, hh=0.006)
    wing_patch(0.14, 0.26, 0.28, 0.38, BLACK, hh=0.009)
    # white leading edge on the teal claw, plus the cyan light strips
    wing_patch(0.69, 0.985, 0.0, 0.19, WHITE, hh=0.006)
    wing_patch(0.72, 0.93, 0.03, 0.16, GLOW, hh=0.014)
    wing_patch(0.4, 0.63, 0.03, 0.16, GLOW, hh=0.01)
    wing_patch(0.74, 0.94, 0.36, 0.64, WHITE, hh=0.007)
    wing_patch(0.76, 0.9, 0.85, 0.97, GLOW, hh=0.01)
    wing_patch(0.44, 0.6, 0.6, 0.74, GLOW, hh=0.014)

    # ---------------------------------------------------------- engine
    EX, EZ = 0.47, 0.13
    NAC = Body([(-0.3, 0.1, 0.03, 0.2), (-0.14, 0.15, -0.02, 0.265), (0.3, 0.19, -0.06, 0.32),
                (0.8, 0.2, -0.07, 0.33), (0.98, 0.175, -0.045, 0.305)], xo=EX)

    def nac_mat(i, a):
        if a < -40 or a > 140:
            return DARK
        return WHITE if a < 62 else TEAL

    NAC.loft(nac_mat, caps=(BLACK, ENGINE))
    # intake lip ring, raised top plate, side light, seam
    b.lathe_y(EX, 0.115, [(-0.3, 0.07), (-0.325, 0.085), (-0.31, 0.11), (-0.28, 0.105)], [WHITE, WHITE, WHITE])
    b.lathe_y(EX, 0.115, [(-0.329, 0.0), (-0.329, 0.07)], [BLACK])
    NAC.patch(-0.08, 0.36, -30, 30, TEAL, out=0.01)
    NAC.patch(0.0, 0.26, -11, 11, WHITE, out=0.018)
    NAC.patch(0.2, 0.72, 82, 100, GLOW, out=0.014)
    NAC.patch(0.12, 0.76, 104, 122, DARK, out=0.008)
    NAC.patch(0.8, 0.82, -60, 150, BLACK, out=0.003)
    # nozzle: collar, glow ring, dark bell, recessed emitter
    b.lathe_y(EX, EZ, [(0.95, 0.17), (1.04, 0.17), (1.04, 0.2), (1.1, 0.2), (1.1, 0.178), (1.14, 0.178),
                       (1.14, 0.168), (1.3, 0.155), (1.34, 0.14), (1.34, 0.118), (1.26, 0.108), (1.26, 0.0)],
               [ENGINE, WHITE, WHITE, WHITE, GLOW, GLOW, ENGINE, ENGINE, DARK, BLACK, GLOW, GLOW])

    # ------------------------------------------------------------- fin
    FZ0, FZ1, CANT = 0.3, 0.76, tan(radians(24))
    FX = EX + 0.05
    b.box(FX - 0.07, FX + 0.07, 0.38, 1.0, 0.3, 0.375, WHITE)
    b.box(FX - 0.04, FX + 0.04, 0.345, 0.39, 0.315, 0.36, BLACK)

    def fp(f, c, off):
        z = lerp(FZ0, FZ1, f)
        y = lerp(lerp(0.42, 0.98, f), lerp(1.04, 1.27, f), c)
        return (FX + (z - FZ0) * CANT + off, y, z)

    def fth(f):
        return lerp(0.034, 0.014, f)

    def fin_seg(f0, f1, m, c0=0.0, c1=1.0, oa=lambda f: -fth(f), ob=fth):
        quad = [(f0, c0), (f0, c1), (f1, c1), (f1, c0)]
        b.prism([fp(f, c, oa(f)) for f, c in quad], [fp(f, c, ob(f)) for f, c in quad], m)

    fin_seg(0.0, 0.76, TEAL)
    fin_seg(0.76, 0.785, BLACK, c0=0.02, c1=0.98)
    fin_seg(0.785, 1.0, WHITE)
    fin_seg(0.0, 0.76, WHITE, c0=0.0, c1=0.1, oa=lambda f: -fth(f) - 0.005, ob=lambda f: fth(f) + 0.005)
    for side in (1, -1):
        if side == 1:
            oa, ob = fth, (lambda f: fth(f) + 0.008)
        else:
            oa, ob = (lambda f: -fth(f) - 0.008), (lambda f: -fth(f))
        fin_seg(0.3, 0.68, GLOW, c0=0.46, c1=0.58, oa=oa, ob=ob)
        fin_seg(0.08, 0.22, WHITE, c0=0.22, c1=0.86, oa=oa, ob=ob)
        fin_seg(0.3, 0.68, DARK, c0=0.68, c1=0.9, oa=oa, ob=ob)
b.S = sk.S = 1

ob, _ = b.finish("ShipZuri", "PlayerShips", location=(8, -5, 0))

# merge the unbevelled panels into the finished mesh
pm = bpy.data.meshes.new("ShipZuriPanels")
pm.from_pydata(sk.V, [], sk.F)
for p, mi in zip(pm.polygons, sk.M):
    p.material_index = mi
bm = bmesh.new()
bm.from_mesh(pm)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bm.to_mesh(pm)
bm.free()
bm = bmesh.new()
bm.from_mesh(ob.data)
bm.from_mesh(pm)
bm.to_mesh(ob.data)
bm.free()
bpy.data.meshes.remove(pm)
ob.data.update()
ob.data.calc_loop_triangles()
tris = len(ob.data.loop_triangles)
xs = [v.co.x for v in ob.data.vertices]
ys = [v.co.y for v in ob.data.vertices]
zs = [v.co.z for v in ob.data.vertices]
result = {"tris": tris, "dims": [round(d, 3) for d in ob.dimensions],
          "min": [round(min(a), 3) for a in (xs, ys, zs)], "max": [round(max(a), 3) for a in (xs, ys, zs)]}
