"""Builds "Bolt's ship": a chunky yellow and dark grey fighter. Run inside Blender.

Orientation: nose along -Y, up +Z, origin at the centre. Replaces any existing object named "ShipBolt".
"""
import bpy
from math import tan, radians
from meshkit import Builder, material, lerp

mats = [
    material("Bolt_Yellow", (0.90, 0.36, 0.012), rough=0.5, metal=0.1),
    material("Bolt_Dark", (0.035, 0.037, 0.045), rough=0.55, metal=0.25),
    material("Bolt_Mid", (0.085, 0.09, 0.105), rough=0.55, metal=0.25),
    material("Bolt_Black", (0.008, 0.008, 0.01), rough=0.8),
    material("Bolt_Canopy", (0.018, 0.022, 0.05), rough=0.08, metal=0.6),
    material("Bolt_Glow", (0.7, 0.16, 0.0), emit=(1.0, 0.2, 0.0), strength=1.6),
    material("Bolt_Engine", (0.05, 0.05, 0.062), rough=0.4, metal=0.5),
]
YEL, DARK, MID, BLACK, CANOPY, GLOW, ENG = range(7)
B = Builder(mats)
box, prism = B.box, B.prism


def tube(rings, m):
    """Skin through rings of equal point count, capped at both ends. m: one material or one per segment."""
    n = len(rings[0])
    for i, (a, b) in enumerate(zip(rings, rings[1:])):
        B.add(list(a) + list(b), [(j, (j + 1) % n, n + (j + 1) % n, n + j) for j in range(n)],
              m if isinstance(m, int) else m[i])
    B.add(list(rings[0]), [tuple(range(n))], m if isinstance(m, int) else m[0])
    B.add(list(rings[-1]), [tuple(range(n))], m if isinstance(m, int) else m[-1])


def sec8(y, w, zb, zt, xo=0.0, ct=0.22, cb=0.28, tf=0.72, bf=0.6):
    """Boxy octagon: corners run top-left, top-right, then clockwise seen from the nose."""
    a, b = ct * (zt - zb), cb * (zt - zb)
    return [(xo - tf * w, y, zt), (xo + tf * w, y, zt), (xo + w, y, zt - a), (xo + w, y, zb + b),
            (xo + bf * w, y, zb), (xo - bf * w, y, zb), (xo - w, y, zb + b), (xo - w, y, zt - a)]


def loft8(secs, m, **kw):
    tube([sec8(*s, **kw) for s in secs], m)


# ---------------------------------------------------------------- fuselage
HS = [(-1.45, 0.22, -0.11, 0.04), (-1.22, 0.31, -0.17, 0.12), (-0.80, 0.40, -0.21, 0.20),
      (0.55, 0.42, -0.21, 0.22), (1.00, 0.36, -0.16, 0.20)]


def hull(y):
    for a, b in zip(HS, HS[1:]):
        if a[0] <= y <= b[0]:
            t = (y - a[0]) / (b[0] - a[0])
            return [lerp(a[i], b[i], t) for i in (1, 2, 3)]
    raise ValueError(y)


def skin(y0, y1, k, u0, u1, m, out=0.016, inset=0.01):
    """Raised plate on hull face k (0 top, 1 top-right chamfer, 2 right side, 3 lower chamfer, 4 belly)."""
    ys = [y0] + [h[0] for h in HS if y0 < h[0] < y1] + [y1]
    rings = []
    for y in ys:
        s = sec8(y, *hull(y))
        a, b = s[k], s[(k + 1) % 8]
        ex, ez = b[0] - a[0], b[2] - a[2]
        ln = (ex * ex + ez * ez) ** 0.5
        nx, nz = -ez / ln, ex / ln
        p = [(lerp(a[0], b[0], u), lerp(a[2], b[2], u)) for u in (u0, u1)]
        rings.append([(p[0][0] - nx * inset, y, p[0][1] - nz * inset), (p[1][0] - nx * inset, y, p[1][1] - nz * inset),
                      (p[1][0] + nx * out, y, p[1][1] + nz * out), (p[0][0] + nx * out, y, p[0][1] + nz * out)])
    tube(rings, m)


B.S = 1
loft8(HS, DARK)
# yellow armour over the top, split by panel gaps
skin(-1.42, -1.07, 0, 0.05, 0.95, YEL)
skin(-1.04, -0.03, 0, 0.03, 0.97, YEL)
skin(0.0, 0.97, 0, 0.03, 0.97, YEL)
skin(-1.30, -1.20, 0, 0.3, 0.7, DARK, out=0.024)
# canopy: dark frame, faceted glass
loft8([(-1.03, 0.10, 0.12, 0.185), (-0.78, 0.225, 0.17, 0.25), (-0.40, 0.265, 0.19, 0.275),
       (-0.10, 0.255, 0.19, 0.28), (0.0, 0.20, 0.19, 0.28)], DARK)
loft8([(-0.99, 0.06, 0.15, 0.20), (-0.76, 0.185, 0.21, 0.345), (-0.42, 0.225, 0.23, 0.445),
       (-0.14, 0.215, 0.23, 0.445), (-0.02, 0.165, 0.23, 0.38)], CANOPY, ct=0.5, tf=0.5)
# dorsal block behind the canopy with a dark hatch
loft8([(-0.06, 0.19, 0.18, 0.37), (0.10, 0.27, 0.18, 0.455), (0.60, 0.27, 0.18, 0.435), (0.86, 0.21, 0.18, 0.31)], YEL)
box(-0.145, 0.145, 0.17, 0.51, 0.42, 0.457, BLACK)
box(-0.12, 0.12, 0.195, 0.485, 0.43, 0.468, MID)
box(-0.06, 0.06, 0.25, 0.43, 0.46, 0.478, DARK)
box(-0.05, 0.05, 0.60, 0.84, 0.30, 0.44, DARK)
# rear deck, exhaust recess with louvres
box(-0.17, 0.17, 0.86, 1.03, 0.16, 0.27, DARK)
box(-0.11, 0.11, 0.89, 1.01, 0.27, 0.288, MID)
box(-0.31, 0.31, 0.97, 1.10, -0.13, 0.17, DARK)
box(-0.22, 0.22, 1.09, 1.108, -0.08, 0.11, BLACK)
for z in (-0.045, 0.035):
    box(-0.19, 0.19, 1.10, 1.12, z, z + 0.04, MID)
# belly keel
loft8([(-0.9, 0.12, -0.25, -0.15), (-0.6, 0.24, -0.29, -0.16), (0.7, 0.24, -0.29, -0.16), (0.95, 0.14, -0.24, -0.14)], MID)

for S in (1, -1):
    B.S = S
    # nose: front light, side light, yellow cheek plates
    box(0.055, 0.175, -1.468, -1.44, -0.062, -0.018, GLOW)
    skin(-1.41, -1.25, 2, 0.2, 0.8, GLOW, out=0.01)
    skin(-1.42, -1.07, 1, 0.08, 0.92, YEL)
    skin(-1.04, -0.30, 1, 0.08, 0.92, YEL)
    skin(-0.27, 0.50, 1, 0.08, 0.92, YEL)
    skin(0.53, 0.97, 1, 0.08, 0.92, YEL)
    skin(-1.20, -0.74, 2, 0.0, 0.58, YEL)
    skin(-1.20, -0.74, 2, 0.68, 0.98, MID, out=0.01)
    skin(-1.10, -0.86, 2, 0.74, 0.92, GLOW, out=0.018)
    skin(-0.95, -0.80, 2, 0.14, 0.44, DARK, out=0.024)
    # dorsal side panel
    box(0.262, 0.284, 0.16, 0.56, 0.30, 0.37, DARK)

    # shoulder block between hull and wing, with ribs
    prism([(0.36, -0.72, -0.13), (0.50, -0.60, -0.13), (0.64, -0.40, -0.13), (0.64, 0.50, -0.13), (0.36, 0.50, -0.13)],
          [(0.36, -0.72, 0.14), (0.50, -0.60, 0.14), (0.63, -0.40, 0.14), (0.63, 0.50, 0.14), (0.36, 0.50, 0.14)], MID)
    prism([(0.43, -0.60, 0.13), (0.50, -0.55, 0.13), (0.60, -0.39, 0.13), (0.60, -0.16, 0.13), (0.43, -0.16, 0.13)],
          [(0.43, -0.60, 0.158), (0.50, -0.55, 0.158), (0.59, -0.39, 0.158), (0.59, -0.16, 0.158), (0.43, -0.16, 0.158)], YEL)
    for y in (-0.10, 0.0, 0.10):
        box(0.43, 0.655, y, y + 0.06, -0.10, 0.165, DARK)

    # ------------------------------------------------------------ wing
    XR, XT, ZC = 0.60, 1.38, -0.01

    def wt(x):
        return (x - XR) / (XT - XR)

    def lead(x):
        return lerp(-0.50, -0.34, wt(x))

    def trail(x):
        return lerp(0.62, 0.52, wt(x))

    def wh(x):
        return lerp(0.065, 0.05, wt(x))

    def wing_seg(x0, x1, m, hs=1.0, l1=None, t1=None, inset=0.0):
        l0, t0 = lead(x0) + inset, trail(x0) - inset
        l1 = (lead(x1) if l1 is None else l1) + inset
        t1 = (trail(x1) if t1 is None else t1) - inset
        h0, h1 = wh(x0) * hs, wh(x1) * hs
        prism([(x0, l0, ZC + h0), (x1, l1, ZC + h1), (x1, t1, ZC + h1), (x0, t0, ZC + h0)],
              [(x0, l0, ZC - 0.8 * h0), (x1, l1, ZC - 0.8 * h1), (x1, t1, ZC - 0.8 * h1), (x0, t0, ZC - 0.8 * h0)], m)

    def decal(pts, m, hh=0.012, under=False):
        if under:
            prism([(x, y, ZC - 0.8 * wh(x) + 0.006) for x, y in pts], [(x, y, ZC - 0.8 * wh(x) - hh) for x, y in pts], m)
        else:
            prism([(x, y, ZC + wh(x) - 0.006) for x, y in pts], [(x, y, ZC + wh(x) + hh) for x, y in pts], m)

    def rect(x0, x1, a0, a1, m, hh=0.012, front=True, under=False):
        """Wing-top panel between two offsets from the leading (or trailing) edge."""
        e = lead if front else (lambda x: trail(x))
        sg = 1 if front else -1
        decal([(x0, e(x0) + sg * a0), (x1, e(x1) + sg * a0), (x1, e(x1) + sg * a1), (x0, e(x0) + sg * a1)], m, hh, under)

    def edge_strip(x0, x1, m, front=True, out=0.014, hz=0.6):
        e, sg = (lead, -1) if front else (trail, 1)
        ring = []
        for x, k in ((x0, -1), (x1, -1), (x1, 1), (x0, 1)):
            ring.append((x, e(x), ZC + 0.1 * wh(x) + k * hz * 0.9 * wh(x)))
        prism([(x, y - sg * 0.01, z) for x, y, z in ring], [(x, y + sg * out, z) for x, y, z in ring], m)

    XA, XB, XC = 0.86, 1.125, 1.30
    wing_seg(XR - 0.02, XA, YEL)
    wing_seg(XA, XA + 0.022, BLACK, hs=0.75, inset=0.008)
    wing_seg(XA + 0.022, XB, YEL)
    wing_seg(XB, XB + 0.022, BLACK, hs=0.75, inset=0.008)
    wing_seg(XB + 0.022, XC, DARK)
    wing_seg(XC, XT, DARK, l1=lead(XT) + 0.11, t1=trail(XT) - 0.09)
    # dark leading-edge lips with recessed light strips
    edge_strip(0.66, XA - 0.012, DARK, out=0.016, hz=0.95)
    edge_strip(XA + 0.034, XB - 0.012, DARK, out=0.016, hz=0.95)
    edge_strip(XA + 0.07, XB - 0.045, GLOW, out=0.026, hz=0.45)
    edge_strip(XB + 0.05, XC - 0.02, GLOW, out=0.014, hz=0.45)
    # tail lights on the tip blocks
    edge_strip(XB + 0.05, XC - 0.02, GLOW, front=False, out=0.014, hz=0.45)
    # wing top: dark front band, inset panels, flap band, tip plate with light
    rect(0.66, XA - 0.012, 0.0, 0.07, DARK)
    rect(XA + 0.034, XB - 0.012, 0.0, 0.07, DARK)
    rect(0.66, XA - 0.03, 0.30, 0.62, MID, hh=0.008)
    rect(0.70, XA - 0.07, 0.36, 0.56, DARK, hh=0.014)
    rect(0.66, XA - 0.012, 0.02, 0.10, DARK, front=False)
    rect(XA + 0.034, XB - 0.012, 0.02, 0.10, DARK, front=False)
    rect(XB + 0.05, XC - 0.02, 0.10, 0.50, MID, hh=0.008)
    rect(XB + 0.07, XC - 0.04, 0.06, 0.11, GLOW, hh=0.014, front=False)
    rect(XB + 0.07, XC - 0.04, 0.14, 0.19, GLOW, hh=0.014)
    # underside plate
    rect(0.68, XB - 0.04, 0.14, 0.86, MID, hh=0.012, under=True)

    # ---------------------------------------------------------- engine
    EX, EZ = 0.56, 0.19
    loft8([(0.12, 0.14, 0.08, 0.30), (0.30, 0.23, -0.02, 0.40), (0.80, 0.23, -0.02, 0.40), (0.88, 0.20, 0.0, 0.38)],
          [MID, DARK, MID], xo=EX)
    box(EX - 0.09, EX + 0.09, 0.105, 0.135, 0.13, 0.25, BLACK)
    box(EX - 0.14, EX + 0.14, 0.32, 0.44, 0.39, 0.418, YEL)
    box(EX + 0.222, EX + 0.245, 0.36, 0.72, 0.13, 0.19, BLACK)
    box(EX + 0.24, EX + 0.254, 0.39, 0.69, 0.145, 0.175, GLOW)
    B.lathe_y(EX, EZ, [(0.84, 0.19), (0.96, 0.19), (0.96, 0.215), (1.04, 0.215), (1.04, 0.2), (1.09, 0.2),
                       (1.09, 0.186), (1.36, 0.172), (1.45, 0.152), (1.45, 0.128), (1.30, 0.112)],
              [ENG, ENG, GLOW, GLOW, ENG, ENG, ENG, ENG, BLACK, GLOW, GLOW], n=12)

    # ------------------------------------------------------------- fin
    FZ0, FZ1, CANT = 0.41, 0.90, tan(radians(10))
    box(EX - 0.075, EX + 0.075, 0.46, 1.0, 0.38, 0.455, MID)

    def fp(f, c, off):
        z = lerp(FZ0, FZ1, f)
        y = lerp(lerp(0.48, 0.86, f), lerp(1.06, 1.22, f), c)
        return (EX + (z - FZ0) * CANT + off, y, z)

    def fth(f):
        return lerp(0.036, 0.02, f)

    def fin_seg(f0, f1, m, c0=0.0, c1=1.0, oa=lambda f: -fth(f), ob=fth):
        quad = [(f0, c0), (f0, c1), (f1, c1), (f1, c0)]
        prism([fp(f, c, oa(f)) for f, c in quad], [fp(f, c, ob(f)) for f, c in quad], m)

    fin_seg(0.0, 0.2, DARK)
    fin_seg(0.2, 0.22, BLACK, c0=0.02, c1=0.98)
    fin_seg(0.22, 0.78, YEL)
    fin_seg(0.78, 0.80, BLACK, c0=0.02, c1=0.98)
    fin_seg(0.80, 1.0, YEL)
    fin_seg(0.22, 0.78, DARK, c0=0.0, c1=0.09, oa=lambda f: -fth(f) - 0.005, ob=lambda f: fth(f) + 0.005)
    for sgn in (1, -1):
        if sgn == 1:
            oa, ob = fth, (lambda f: fth(f) + 0.008)
        else:
            oa, ob = (lambda f: -fth(f) - 0.008), (lambda f: -fth(f))
        fin_seg(0.32, 0.68, GLOW, c0=0.66, c1=0.82, oa=oa, ob=ob)
B.S = 1

ob, tris = B.finish("ShipBolt", "PlayerShips", location=(4, -5, 0))
result = {"tris": tris, "dims": [round(d, 3) for d in ob.dimensions]}
