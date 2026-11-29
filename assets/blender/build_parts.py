"""Builds the four ship upgrade parts. Run inside Blender (Scripting tab, or via the MCP connector).

Orientation: forward (barrels) along -Y, up +Z. Replaces any existing Part* objects.
All parts share four materials whose colours the game swaps per ship:
Part_Body, Part_Accent, Part_Dark, Part_Glow.

Origins (attachment conventions):
  PartRapidFire  centre of the housing underside (sits on top of the nose)
  PartShield     centre of the base underside (sits on top of the hull)
  PartWingLaser  centre of the pod's top surface (hangs under a wing)
  PartArmor      middle of the inner face, plates extend towards +X (right side of the hull)
"""
import bpy
from math import cos, sin, pi, radians, hypot
from meshkit import Builder, material

COLLECTION = "Parts"


def part_materials():
    return [
        material("Part_Body", (0.35, 0.35, 0.35), rough=0.5, metal=0.2),
        material("Part_Accent", (0.7, 0.05, 0.05), rough=0.45, metal=0.1),
        material("Part_Dark", (0.03, 0.03, 0.03), rough=0.55, metal=0.3),
        material("Part_Glow", (0.05, 0.3, 0.6), emit=(0.0, 0.3, 1.0), strength=2.0),
    ]


BODY, ACC, DARK, GLOW = range(4)


def octagon(hw, z0, z1, c):
    """Chamfered box cross-section in XZ."""
    return [(-hw + c, z0), (hw - c, z0), (hw, z0 + c), (hw, z1 - c),
            (hw - c, z1), (-hw + c, z1), (-hw, z1 - c), (-hw, z0 + c)]


def both_sides(b, fn):
    for s in (1, -1):
        b.S = s
        fn()
    b.S = 1


# ------------------------------------------------------------ rapid-fire cannon
def build_rapid_fire(mats, location):
    b = Builder(mats)
    AZ = 0.135  # barrel cluster axis height

    # housing core
    b.plate_y(octagon(0.118, 0.0, 0.25, 0.05), -0.22, 0.24, DARK)
    # rear top cap (accent) with sloped front, and front top plate (body)
    b.plate_x([(-0.03, 0.245), (0.03, 0.28), (0.2, 0.28), (0.245, 0.255), (0.245, 0.245)], -0.08, 0.08, ACC)
    b.box(-0.045, 0.045, 0.06, 0.18, 0.278, 0.29, BODY)
    b.plate_x([(-0.23, 0.245), (-0.21, 0.268), (-0.09, 0.268), (-0.07, 0.245)], -0.085, 0.085, BODY)
    b.box(-0.05, 0.05, -0.062, -0.04, 0.245, 0.262, GLOW)
    # rear block with exhaust slot
    b.plate_y(octagon(0.095, 0.035, 0.215, 0.035), 0.23, 0.275, BODY)
    b.box(-0.055, 0.055, 0.27, 0.283, 0.085, 0.165, DARK)

    def side():
        # upper side armour with light strips
        b.plate_x([(-0.2, 0.105), (-0.2, 0.19), (-0.16, 0.22), (0.17, 0.22), (0.21, 0.19), (0.21, 0.105)],
                  0.105, 0.148, BODY)
        b.box(0.143, 0.156, -0.0, 0.15, 0.145, 0.18, GLOW)
        b.box(0.143, 0.156, -0.15, -0.06, 0.145, 0.18, GLOW)
        # lower angular fender
        b.plate_x([(-0.21, 0.0), (0.18, 0.0), (0.235, 0.045), (0.18, 0.09), (-0.12, 0.09), (-0.21, 0.04)],
                  0.085, 0.15, ACC)
        b.box(0.145, 0.157, -0.07, 0.1, 0.028, 0.06, DARK)

    both_sides(b, side)

    # collar where the barrels enter the housing
    b.lathe_y(0, AZ, [(-0.335, 0.085), (-0.31, 0.112), (-0.21, 0.112)], [ACC, ACC], n=10)
    b.lathe_y(0, AZ, [(-0.36, 0.095), (-0.335, 0.095)], [DARK], n=10)
    # spindle and clamps
    b.lathe_y(0, AZ, [(-0.74, 0.02), (-0.3, 0.03)], [DARK], n=6)
    b.lathe_y(0, AZ, [(-0.67, 0.1), (-0.625, 0.1)], [DARK], n=10)
    b.lathe_y(0, AZ, [(-0.5, 0.094), (-0.475, 0.094)], [DARK], n=10)
    # three barrels with glowing muzzles
    for i in range(3):
        a = radians(90 + 120 * i)
        cx, cz = 0.054 * cos(a), AZ + 0.054 * sin(a)
        b.lathe_y(cx, cz, [(-0.753, 0.025), (-0.765, 0.025), (-0.765, 0.04), (-0.7, 0.04), (-0.7, 0.031), (-0.3, 0.031)],
                  [GLOW, DARK, DARK, DARK, DARK, DARK], n=8)
    return b.finish("PartRapidFire", COLLECTION, location)


# ------------------------------------------------------------ shield generator
def build_shield(mats, location):
    b = Builder(mats)

    def wedge(prof, centre_deg, half_deg, m):
        """Plate between two angles; prof is (distance of the flat outer face from the axis, z)."""
        k = 1 / cos(radians(half_deg))
        ends = []
        for a in (radians(centre_deg - half_deg), radians(centre_deg + half_deg)):
            ends.append([(d * k * cos(a), d * k * sin(a), z) for d, z in prof])
        b.prism(ends[0], ends[1], m)

    def strip(p0, p1, t0, t1, depth, out):
        """Profile of a light strip lying on the face p0 -> p1."""
        dx, dz = p1[0] - p0[0], p1[1] - p0[1]
        ln = hypot(dx, dz)
        nx, nz = dz / ln, -dx / ln
        a = (p0[0] + dx * t0, p0[1] + dz * t0)
        c = (p0[0] + dx * t1, p0[1] + dz * t1)
        return [(a[0] - nx * depth, a[1] - nz * depth), (a[0] + nx * out, a[1] + nz * out),
                (c[0] + nx * out, c[1] + nz * out), (c[0] - nx * depth, c[1] - nz * depth)]

    # dark core that shows in the gaps between plates
    b.lathe_z([(0.272, 0.0), (0.272, 0.068), (0.222, 0.1), (0.172, 0.19), (0.172, 0.215)],
              [DARK, DARK, DARK, DARK, DARK], n=16)
    FOOT = [(0.2, 0.0), (0.3, 0.0), (0.3, 0.045), (0.262, 0.088), (0.2, 0.088)]
    LOW = [(0.2, 0.0), (0.288, 0.0), (0.288, 0.052), (0.258, 0.08), (0.2, 0.08)]
    UP = [(0.16, 0.098), (0.25, 0.098), (0.198, 0.2), (0.16, 0.2)]
    for i in range(8):
        c = 45 * i + 22.5
        if i % 2 == 0:
            wedge(FOOT, c, 19, ACC)
            wedge(UP, c, 19, BODY)
            wedge(strip(UP[1], UP[2], 0.3, 0.62, 0.01, 0.006), c, 10, GLOW)
        else:
            wedge(LOW, c, 19, BODY)
            wedge(strip(LOW[1], LOW[2], 0.3, 0.75, 0.01, 0.006), c, 10, GLOW)
            wedge(UP, c, 19, ACC)
    # collar and glass dome
    b.lathe_z([(0.178, 0.195), (0.178, 0.228), (0.15, 0.245)], [ACC, ACC, ACC], n=16)
    b.lathe_z([(0.138, 0.235), (0.138, 0.265), (0.118, 0.305), (0.078, 0.337), (0.03, 0.352)],
              [GLOW, GLOW, GLOW, GLOW, GLOW], n=12)
    return b.finish("PartShield", COLLECTION, location)


# ------------------------------------------------------------ wing laser
def build_wing_laser(mats, location):
    b = Builder(mats)
    AZ = -0.118  # barrel axis

    # pod core, mounting pylon
    b.plate_y(octagon(0.095, -0.215, -0.02, 0.04), -0.2, 0.2, DARK)
    b.box(-0.04, 0.04, -0.12, 0.14, -0.03, 0.0, DARK)
    # top armour (accent) around the pylon; its top face is the mounting surface
    b.plate_x([(-0.21, -0.045), (-0.155, -0.007), (0.165, -0.007), (0.225, -0.04), (0.225, -0.06), (-0.21, -0.06)],
              -0.075, 0.075, ACC)
    # front collar and rear cap
    b.plate_y(octagon(0.108, -0.226, -0.03, 0.045), -0.235, -0.175, BODY)
    b.plate_y(octagon(0.085, -0.2, -0.045, 0.035), 0.19, 0.24, BODY)
    b.box(-0.045, 0.045, 0.235, 0.25, -0.16, -0.085, DARK)
    b.box(-0.03, 0.03, 0.246, 0.255, -0.14, -0.105, GLOW)
    # keel
    b.plate_x([(-0.15, -0.21), (-0.11, -0.228), (0.13, -0.228), (0.17, -0.21)], -0.05, 0.05, ACC)

    def side():
        b.plate_x([(-0.16, -0.055), (0.15, -0.055), (0.185, -0.085), (0.185, -0.125), (-0.16, -0.125)],
                  0.085, 0.11, BODY)
        b.box(0.104, 0.117, -0.09, 0.12, -0.105, -0.075, GLOW)
        b.plate_x([(-0.16, -0.14), (0.185, -0.14), (0.185, -0.165), (0.13, -0.205), (-0.1, -0.205), (-0.16, -0.17)],
                  0.075, 0.108, ACC)
        b.box(0.065, 0.1, -0.12, 0.1, -0.03, -0.045, DARK)

    both_sides(b, side)

    # thick barrel with stepped muzzle and glowing bore
    b.lathe_y(0, AZ, [(-0.51, 0.05), (-0.53, 0.05), (-0.53, 0.08), (-0.455, 0.08), (-0.455, 0.062), (-0.34, 0.062),
                      (-0.34, 0.076), (-0.29, 0.076), (-0.29, 0.062), (-0.2, 0.062)],
              [GLOW, DARK, DARK, DARK, DARK, DARK, ACC, ACC, DARK, DARK], n=12)
    b.lathe_y(0, AZ, [(-0.262, 0.07), (-0.262, 0.092), (-0.23, 0.092)], [BODY, BODY, BODY], n=8)
    return b.finish("PartWingLaser", COLLECTION, location)


# ------------------------------------------------------------ armour plating
def build_armor(mats, location):
    b = Builder(mats)

    def slab(pts, x0, x1, m, ch=0.022):
        """Thick plate in the YZ plane with a chamfered outer face."""
        n = len(pts)
        cy = sum(p[0] for p in pts) / n
        cz = sum(p[1] for p in pts) / n
        ring0 = [(x0, y, z) for y, z in pts]
        ring1 = [(x1 - ch, y, z) for y, z in pts]
        ring2 = []
        for y, z in pts:
            d = hypot(y - cy, z - cz)
            f = (d - ch * 1.3) / d
            ring2.append((x1, cy + (y - cy) * f, cz + (z - cz) * f))
        faces = [tuple(range(n))]
        for r in (0, 1):
            faces += [(r * n + j, r * n + (j + 1) % n, (r + 1) * n + (j + 1) % n, (r + 1) * n + j) for j in range(n)]
        faces.append(tuple(range(2 * n, 3 * n)))
        b.add(ring0 + ring1 + ring2, faces, m)

    # backing plate against the hull (flat inner face at x = 0)
    b.plate_x([(-0.4, -0.09), (-0.36, 0.06), (-0.2, 0.12), (0.36, 0.12), (0.42, 0.0), (0.34, -0.12), (-0.3, -0.12)],
              0.0, 0.03, DARK)
    # rear upper plate (lowest layer)
    slab([(0.1, -0.05), (0.14, 0.15), (0.38, 0.13), (0.45, 0.02), (0.4, -0.07)], 0.02, 0.07, BODY)
    # long centre plate with the light strip
    slab([(-0.33, -0.03), (-0.22, 0.115), (0.2, 0.115), (0.3, 0.03), (0.22, -0.075), (-0.25, -0.075)],
         0.02, 0.095, ACC)
    b.plate_x([(-0.12, 0.035), (-0.105, 0.065), (0.17, 0.065), (0.185, 0.035)], 0.085, 0.102, GLOW)
    b.plate_x([(-0.14, 0.02), (-0.115, 0.078), (0.18, 0.078), (0.205, 0.02)], 0.08, 0.097, DARK)
    # front plate, overlapping the centre plate
    slab([(-0.45, -0.04), (-0.41, 0.07), (-0.2, 0.15), (-0.11, 0.09), (-0.17, -0.05), (-0.37, -0.105)],
         0.03, 0.12, BODY)
    b.plate_x([(-0.385, -0.02), (-0.365, 0.045), (-0.33, 0.058), (-0.35, -0.03)], 0.11, 0.126, ACC)
    # lower rear plate, outermost
    slab([(-0.1, -0.15), (-0.13, -0.085), (-0.04, -0.02), (0.3, -0.02), (0.38, -0.09), (0.33, -0.15)],
         0.04, 0.118, BODY)
    b.plate_x([(0.02, -0.115), (0.03, -0.085), (0.24, -0.085), (0.26, -0.115)], 0.108, 0.124, ACC)
    # bolts
    for y, z in ((-0.29, 0.085), (0.31, -0.1), (0.36, 0.08)):
        b.plate_x([(y - 0.014, z), (y, z + 0.014), (y + 0.014, z), (y, z - 0.014)], 0.03, 0.125 if y < 0.33 else 0.076, DARK)
    return b.finish("PartArmor", COLLECTION, location)


def build_all():
    mats = part_materials()
    out = {}
    for fn, loc in ((build_rapid_fire, (-3, -13, 0)), (build_shield, (-1, -13, 0)),
                    (build_wing_laser, (1, -13, 0)), (build_armor, (3, -13, 0))):
        ob, tris = fn(mats, loc)
        me = ob.data
        used = sorted({me.materials[p.material_index].name for p in me.polygons})
        xs = [v.co.x for v in me.vertices]
        ys = [v.co.y for v in me.vertices]
        zs = [v.co.z for v in me.vertices]
        out[ob.name] = {
            "tris": tris,
            "dims": [round(max(a) - min(a), 3) for a in (xs, ys, zs)],
            "min": [round(min(a), 3) for a in (xs, ys, zs)],
            "max": [round(max(a), 3) for a in (xs, ys, zs)],
            "slots": [m.name for m in me.materials],
            "used": used,
        }
    return out


if __name__ == "__main__":
    result = build_all()
