"""Exterior and plant parts, built to docs/research/visual-spec.md. Metres, z up."""
import math
import random
import numpy as np
from .mb import MB, ccw, tess, rotz, rotx, roty, srgb
from .kit_interior import cards, foliage_row, planter, panel_xz

PI = math.pi


# ------------------------------------------------------------- facade system
class Face:
    """A straight facade from a to b (plan points), outside on the RIGHT of a->b. s = metres from a, d = projection."""

    def __init__(self, m, a, b):
        self.m = m
        self.a = np.array(a, float)
        v = np.array(b, float) - self.a
        self.len = float(np.linalg.norm(v))
        self.t = v / self.len
        self.n = np.array([self.t[1], -self.t[0]])
        self.rz = math.atan2(self.t[1], self.t[0])

    def p(self, s, d, z):
        q = self.a + self.t * s + self.n * d
        return (q[0], q[1], z)

    def slab(self, s0, s1, z0, z1, d, mat, back=0.0, color=None, caps=True):
        """Plain box projecting d from the wall line."""
        p, m = self.p, self.m
        m.quad(p(s0, d, z0), p(s1, d, z0), p(s1, d, z1), p(s0, d, z1), mat, color=color)
        m.quad(p(s0, back, z0), p(s0, d, z0), p(s0, d, z1), p(s0, back, z1), mat, color=color)
        m.quad(p(s1, d, z0), p(s1, back, z0), p(s1, back, z1), p(s1, d, z1), mat, color=color)
        if caps:
            m.quad(p(s0, d, z1), p(s1, d, z1), p(s1, back, z1), p(s0, back, z1), mat, color=color)
            m.quad(p(s0, back, z0), p(s1, back, z0), p(s1, d, z0), p(s0, d, z0), mat, color=color)

    def clad(self, s0, s1, z0, z1, d, mat, rib=.6, depth=.06):
        """Ribbed cassette panel: shallow folded profile, so the lower edge reads as the fine saw-tooth of the photos."""
        from . import materials as M
        m, p = self.m, self.p
        n = max(1, round((s1 - s0) / rib))
        w = (s1 - s0) / n
        prof = []
        for i in range(n):
            s = s0 + i * w
            prof += [(s, d - depth), (s + w * .16, d), (s + w, d)]
        prof.append((s1, d - depth))
        t = M.tile(mat)
        V, F, UV = [], [], []
        for (a, da), (b, db) in zip(prof[:-1], prof[1:]):
            k = len(V)
            V += [p(a, da, z0), p(b, db, z0), p(b, db, z1), p(a, da, z1)]
            F.append((k, k + 1, k + 2, k + 3))
            UV += [(a / t[0], z0 / t[1]), (b / t[0], z0 / t[1]), (b / t[0], z1 / t[1]), (a / t[0], z1 / t[1])]
        m.add(V, F, mat, uvs=UV)
        for s, sg in ((s0, 1), (s1, -1)):
            q = [p(s, 0, z0), p(s, d - depth, z0), p(s, d - depth, z1), p(s, 0, z1)]
            m.quad(*(q if sg > 0 else q[::-1]), mat)
        for z, up in ((z0, 0), (z1, 1)):
            pts = [p(s, dd, z) for s, dd in prof] + [p(s1, 0, z), p(s0, 0, z)]
            pts2 = [(s, -dd) for s, dd in prof] + [(s1, 0), (s0, 0)]
            _, tri = tess([pts2])
            m.add(pts, tri if up else [x[::-1] for x in tri], mat)

    def louvre(self, s0, s1, z0, z1, d=.10, pitch=.32):
        """Dark vertical blades in a recess."""
        m, p = self.m, self.p
        m.quad(p(s0, .01, z0), p(s1, .01, z0), p(s1, .01, z1), p(s0, .01, z1), 'facade_dark')
        n = max(2, round((s1 - s0) / pitch))
        for i in range(n):
            s = s0 + (i + .5) * (s1 - s0) / n
            c = p(s, d + .10, z0)
            m.box(c[0], c[1], z0, .07, .24, z1 - z0, 'facade_dark', rz=self.rz, skip='N')

    def purple(self, s0, s1, z0, z1, d, seed=0, leaves=3, joints=6.0, keep=None):
        """Printed brand wrap on a box frame with fine joints and scattered blossoms."""
        self.slab(s0, s1, z0, z1, d, 'facade_purple')
        k = max(1, round((s1 - s0) / joints))
        for i in range(1, k):
            c = self.p(s0 + (s1 - s0) * i / k, d + .004, z0)
            self.m.box(c[0], c[1], z0 + .05, .03, .02, z1 - z0 - .1, 'facade_dark', rz=self.rz, skip='NTB')
        r = random.Random(seed)
        h = z1 - z0
        for i in range(leaves):
            sz = r.uniform(.30, .62) * h * .62
            s = r.uniform(s0 + sz, s1 - sz)
            z = r.choice((z0 + sz * .9, z1 - sz * .9)) if r.random() < .7 else r.uniform(z0 + sz, z1 - sz)
            if keep and keep[0] - sz < s < keep[1] + sz:       # leave the logo clear
                s = keep[0] - sz if s < (keep[0] + keep[1]) / 2 else keep[1] + sz
                if not s0 + sz * .5 < s < s1 - sz * .5:
                    continue
            self.blossom(s, z, sz, d + .015, r.uniform(0, 6.28))

    def _shape(self, pts, d, cols, mat='wrap_print'):
        """pts (s,z) polygon with per-point colours, triangle fan from the first point."""
        cc = [srgb(c) for c in cols]
        F, C = [], []
        for i in range(1, len(pts) - 1):
            F.append((0, i, i + 1))
            C += [cc[0], cc[i], cc[i + 1]]
        self.m.add([self.p(s, d, z) for s, z in pts], F, mat, ccol=C)

    def petal(self, s, z, L, W, an, d, c0, c1):
        """One pointed petal starting at (s,z)."""
        ca, sa = math.cos(an), math.sin(an)
        prof = [(0, 0), (.20, .34), (.45, .5), (.70, .42), (1, 0), (.70, -.42), (.45, -.5), (.20, -.34)]
        pts = [(s + (u * L) * ca - (v * W) * sa, z + (u * L) * sa + (v * W) * ca) for u, v in prof]
        if (pts[1][0] - pts[0][0]) * (pts[2][1] - pts[0][1]) - (pts[2][0] - pts[0][0]) * (pts[1][1] - pts[0][1]) < 0:
            pts = pts[:1] + pts[1:][::-1]
        lerp = lambda u: tuple(a + (b - a) * u for a, b in zip(_rgb(c0), _rgb(c1)))
        us = [0, .20, .45, .70, 1, .70, .45, .20]
        self._shape(pts, d, [lerp(u) for u in us])

    def blossom(self, s, z, r, d, rot=0.0):
        for i in range(5):
            self.petal(s, z, r, r * .62, rot + i * 2 * PI / 5, d + i * .003, '#ff8a4a' if i % 2 else '#f4553f', '#c22a4e' if i % 2 else '#e8574e')

    def logo(self, s, z, h, d, kannada=False):
        """White 'nexus SHANTINIKETAN' with the petal star, left edge at s, baseline of the first word at z. h = x-height-ish size."""
        star = [('#ffc42e', '#f7941d', 90), ('#f7941d', '#f15a29', 25), ('#ffc42e', '#f7941d', 155), ('#ef4136', '#d91c5c', -30), ('#ef4136', '#d91c5c', 210)]
        cx, cz = s + h * .52, z + h * .42
        for i, (a, b, an) in enumerate(star):
            t = math.radians(an)
            self.petal(cx + math.cos(t) * h * .06, cz + math.sin(t) * h * .06, h * .52, h * .30, t, d + .02 + i * .003, a, b)
        x = s + h * 1.18
        o = self.p(x, d, z)
        self.m.text('ನೆಕ್ಸಸ್' if kannada else 'nexus', h * (1.05 if kannada else 1.35), 'sign_white', depth=.08, x=o[0], y=o[1], z=o[2], rz=self.rz,
                    align='LEFT', bold=0, font='kn' if kannada else None, res=2)
        o = self.p(x, d, z - h * .62)
        self.m.text('ಶಾಂತಿನಿಕೇತನ್' if kannada else 'SHANTINIKETAN', h * (.62 if kannada else .46), 'sign_white', depth=.06, x=o[0], y=o[1], z=o[2], rz=self.rz,
                    align='LEFT', bold=0, spacing=1.0 if kannada else 1.06, font='kn' if kannada else None, res=2)

    def disc(self, s, z, r=.85, d=.4, color='#e8e6e2'):
        """Round brand disc on a short stem; the brand itself is drawn by the app."""
        R = rotz(self.rz) @ rotx(PI / 2)
        c = self.p(s, d + .02, z)
        self.m.cyl(c[0], c[1], z, r, .18, 'metal_dark', n=24, caps='', R=R)
        c = self.p(s, d + .20, z)
        ring = [(c[0] + self.t[0] * r * math.cos(a), c[1] + self.t[1] * r * math.cos(a), z + r * math.sin(a)) for a in np.linspace(0, 2 * PI, 25)[:-1]]
        self.m.poly(ring, 'paint', color=color)

    def windows(self, s0, s1, z0, z1, d=.05, mull=1.5, glow=True):
        """Dark framed shop glazing."""
        m, p = self.m, self.p
        m.quad(p(s0, d, z0), p(s1, d, z0), p(s1, d, z1), p(s0, d, z1), 'glass_facade')
        k = max(1, round((s1 - s0) / mull))
        for i in range(k + 1):
            c = p(s0 + (s1 - s0) * i / k, d + .04, z0)
            m.box(c[0], c[1], z0, .07, .12, z1 - z0, 'metal_dark', rz=self.rz, skip='TB')
        for z in (z0, z1 - .08):
            c = p((s0 + s1) / 2, d + .04, z)
            m.box(c[0], c[1], z, s1 - s0, .14, .08, 'metal_dark', rz=self.rz)


def _rgb(c):
    if isinstance(c, str):
        c = c.lstrip('#')
        return tuple(int(c[i:i + 2], 16) / 255 for i in (0, 2, 4))
    return c


def facade_sample():
    """An 26 m corner bay, NE-corner style (ext04): both tones, louvres, wrap and logo."""
    m = MB('facade_sample')
    A, B = Face(m, (0, 0), (18, 0)), Face(m, (18, 0), (18, 14))
    m.prism([(0, 0), (18, 0), (18, 14), (0, 14)], 0, 24.8, 'roof', side='facade_dark', caps='T')
    L, Md = 'facade_light', 'facade_mid'
    A.clad(0, 6.5, 0, 4.4, .30, L); A.louvre(6.5, 8.5, 0, 4.4); A.clad(8.5, 18.3, 0, 4.4, .30, Md)
    A.clad(0, 4, 4.4, 8.8, .5, Md); A.louvre(4, 6, 4.4, 8.8); A.clad(6, 18.45, 4.4, 8.8, .45, L)
    A.louvre(0, 1.8, 8.8, 13.2); A.purple(1.8, 18.7, 8.8, 13.2, .70, seed=3, leaves=3, keep=(9.3, 15.5)); A.logo(9.5, 10.9, 1.15, .72)
    A.clad(0, 10, 13.2, 17.8, .45, L); A.louvre(10, 12.2, 13.2, 17.8); A.clad(12.2, 18.35, 13.2, 17.8, .35, Md)
    A.clad(0, 6, 17.8, 24.8, .75, L); A.louvre(6, 8.4, 18.8, 24.0, d=.5); A.clad(8.4, 18.8, 17.8, 24.8, .80, L)
    B.clad(-.3, 14, 0, 4.4, .30, Md); B.clad(-.45, 8, 4.4, 8.8, .45, L); B.louvre(8, 10, 4.4, 8.8); B.clad(10, 14, 4.4, 8.8, .5, Md)
    B.purple(-.7, 9, 8.8, 13.2, .70, seed=8, leaves=3); B.louvre(9, 11, 8.8, 13.2); B.clad(11, 14, 8.8, 13.2, .4, L)
    B.clad(-.35, 7, 13.2, 17.8, .35, Md); B.louvre(7, 9, 13.2, 17.8); B.clad(9, 14, 13.2, 17.8, .45, L)
    B.clad(-.8, 14, 17.8, 24.8, .80, L)
    return m


# ------------------------------------------------------------- entrance
def entrance_canopy(w=18.0, d=7.5, fins=13, lit=9):
    """South canopy: deep dark steel fins cantilevered from the wall (at y=0) towards -y, rising slightly, glass on top,
    LED line under nine of them. z=0 is the fin underside at the wall."""
    m = MB('entrance_canopy')
    r = random.Random(4)
    on = set(r.sample(range(fins), lit))
    tilt = .10
    for i in range(fins):
        x = -w / 2 + .15 + (w - .3) * i / (fins - 1)
        hw = .11
        prof = [(0, 0), (-d, tilt * d + .22), (-d, tilt * d + .62), (0, .95)]
        P = [(x + s * hw, y, z) for s in (-1, 1) for y, z in prof]
        m.add(P, [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6)], 'canopy_steel')
        if i in on:
            z = lambda y: (tilt * d + .22) * (-y / d) - .012
            m.beam((x, -.5, z(-.5)), (x, -d + .3, z(-d + .3)), .07, .025, 'light_warm')
    zt = lambda y: .97 + (tilt * d + .62 - .95) * (-y / d)
    m.quad((-w / 2, -d - .15, zt(-d)), (w / 2, -d - .15, zt(-d)), (w / 2, 0, zt(0)), (-w / 2, 0, zt(0)), 'glass_clear')
    for y in (-d - .12, -d * .66, -d * .33, -.06):
        m.box(0, y, zt(y) - .10, w, .10, .12, 'canopy_steel')
    n = 12
    for i in range(1, n):
        x = -w / 2 + w * i / n
        m.beam((x, 0, zt(0) + .03), (x, -d - .12, zt(-d) + .03), .04, .04, 'steel', skip_ends=True)
    return m


def flat_canopy(w=14.0, d=4.5):
    """Simpler flat canopy of the east and north doors: thin pale edge, ribbed underside, two brackets."""
    m = MB('flat_canopy')
    m.box(0, -d / 2, .0, w, d, .28, 'metal_grey', skip='')
    for i in range(int(w / .5)):
        m.box(-w / 2 + (i + .5) * .5, -d / 2, -.05, .10, d - .2, .05, 'canopy_steel', skip='T')
    for s in (-1, 1):
        m.beam((s * w * .38, 0, 1.9), (s * w * .38, -d * .8, .28), .07, .07, 'canopy_steel')
    return m


def entrance_stairs(w=20.0, n1=7, n2=6, rise=.15, tread=.42, land=2.6, flank=True):
    """Two wide granite flights with a landing, small square amber lights in the risers, sloping pale side walls with a steel
    rail and planting outside. Top edge at y=0,z=0, descends towards -y."""
    m = MB('entrance_stairs')
    y, z = 0.0, 0.0
    r = random.Random(6)
    k = 0
    pts = [(0.0, 0.0)]
    for fl, n in enumerate((n1, n2)):
        for i in range(n):
            m.quad((-w / 2, y, z - rise), (w / 2, y, z - rise), (w / 2, y, z), (-w / 2, y, z), 'steps_grey')
            q = int(w / 3.2)
            for j in range(q):
                x = -w / 2 + 1.2 + (j + (k % 2) * .5) * 3.2
                if x < w / 2 - .4:
                    m.box(x, y - .006, z - rise + .03, .16, .012, .10, 'metal_dark', skip='N')
                    m.box(x, y - .014, z - rise + .045, .11, .008, .07, 'light_gold', skip='N')
            z -= rise
            k += 1
            last = i == n - 1
            t = (land if fl == 0 else 0) if last else tread
            if t:
                m.quad((-w / 2, y - t, z), (w / 2, y - t, z), (w / 2, y, z), (-w / 2, y, z), 'steps_grey')
                if t > 1:
                    for s in (.7, 1.5):
                        m.quad((-w / 2, y - s - .16, z + .003), (w / 2, y - s - .16, z + .003), (w / 2, y - s, z + .003), (-w / 2, y - s, z + .003), 'granite_pale')
                y -= t
            pts.append((y, z))
    L, H = -y, -z
    if flank:
        for s in (-1, 1):
            x0 = s * (w / 2)
            for xx, f in ((x0, -s), (x0 + s * .55, s)):
                q = [(xx, 0, -H - .3), (xx, -L - .6, -H - .3), (xx, -L - .6, -H + .75), (xx, -.0, .95)]
                m.quad(*(q if f < 0 else q[::-1]), 'panel_plain')
            q = [(x0, -L - .6, -H + .75), (x0 + s * .55, -L - .6, -H + .75), (x0 + s * .55, 0, .95), (x0, 0, .95)]
            m.quad(*(q if s > 0 else q[::-1]), 'granite_pale')
            q = [(x0, -L - .6, -H - .3), (x0 + s * .55, -L - .6, -H - .3), (x0 + s * .55, -L - .6, -H + .75), (x0, -L - .6, -H + .75)]
            m.quad(*(q if s > 0 else q[::-1]), 'panel_plain')
            xr = x0 - s * .12
            m.tube([(xr, 0, .82), (xr, -L - .5, -H + .62)], .028, 'steel', n=6)
    return m, L, H


# ------------------------------------------------------------- drums
def ramp_drum(r=10.8, levels=6, h=4.1, a0=0.0, a1=2 * PI, base=0.0, fins=200, seed=2, crown=1.6):
    """Car-park ramp drum: pale vertical fins in front of dark decks, with long horizontal openings staggered by level."""
    m = MB('ramp_drum')
    H = base + levels * h + crown
    n = 72
    m.lathe([(r - .9, base), (r - .9, H - .2)], 'facade_dark', n=n, a0=a0, a1=a1)
    for l in range(levels + 1):
        z = base + l * h
        zb = max(base, z - 1.1)
        m.lathe([(r - .95, zb), (r - .12, zb), (r - .12, z + 1.35), (r - .95, z + 1.35)], 'fin_pale', n=n, a0=a0, a1=a1, smooth=False)
    m.lathe([(r - .95, H - .3), (r + .05, H - .3), (r + .05, H), (r - .95, H)], 'fin_pale', n=n, a0=a0, a1=a1, smooth=False)
    sect = 14                      # openings per turn
    k = int(fins * (a1 - a0) / (2 * PI))
    for i in range(k):
        t = a0 + (i + .5) * (a1 - a0) / k
        c, s = math.cos(t), math.sin(t)
        segs, z0 = [], base
        for l in range(levels):
            ph = (t / (2 * PI) * sect + (l % 2) * .42 + .1 * l) % 1
            if ph < .72:
                o0, o1 = base + l * h + 1.36, base + (l + 1) * h - 1.11
                segs.append((z0, o0))
                z0 = o1
        segs.append((z0, H + .25))
        for a, b in segs:
            m.box(r * c, r * s, a, .26, .075, b - a, 'fin_pale', rz=t, skip='WTB' if b < H else 'WB')
    return m


def plant_drum(r=8.2, h=6.4, n=20, rows=22, gap=None):
    """Open round enclosure round the cooling towers: black horizontal louvre blades on a pale steel frame leaning on posts."""
    m = MB('plant_drum')
    for i in range(n):
        a, b = 2 * PI * i / n, 2 * PI * (i + 1) / n
        p, q = np.array([math.cos(a), math.sin(a)]), np.array([math.cos(b), math.sin(b)])
        for j in range(rows):
            z = .5 + (h - .7) * j / rows
            dz = (h - .7) / rows
            o = [(*(p * r), z), (*(q * r), z), (*(q * (r - .10)), z + dz * .82), (*(p * (r - .10)), z + dz * .82)]
            m.quad(*o, 'facade_dark')
            m.quad(*o[::-1], 'facade_dark')
        c = p * (r - .28)
        m.box(c[0], c[1], 0, .12, .12, h + .1, 'steel_white', rz=a, skip='B')
        g = p * (r - 1.7)
        m.beam((*c, h * .92), (*g, 0), .09, .09, 'steel_white', skip_ends=True)
        m.beam((*c, h * .45), (*(p * (r - 1.0)), h * .45), .07, .07, 'steel_white', skip_ends=True)
        for z in (.45, h * .5, h):
            m.beam((*(p * (r - .2)), z), (*(q * (r - .2)), z), .09, .09, 'steel_white', skip_ends=True)
    m.lathe([(r + .12, -.2), (r + .12, .45), (r - .35, .45), (r - .35, 0)], 'concrete', n=48, smooth=False)
    return m


# ------------------------------------------------------------- plant
def cooling_tower(w=3.4, h=3.6):
    m = MB('cooling_tower')
    P, c, d = 'paint', '#d8d2c0', '#b9b29e'
    m.box(0, 0, .35, w, w, .55, P, color=d)
    for sx in (-1, 1):
        for sy in (-1, 1):
            m.box(sx * w * .42, sy * w * .42, 0, .18, .18, .35, P, color='#8d9196', skip='TB')
            m.box(sx * w * .48, sy * w * .48, .9, .10, .10, 1.2, P, color='#8d9196', skip='TB')
    for i in range(8):            # air inlet louvres
        z = .92 + i * .15
        for a in range(4):
            q = rotz(a * PI / 2)
            v = np.array([(-w * .47, -w * .5, z), (w * .47, -w * .5, z), (w * .47, -w * .46, z + .13), (-w * .47, -w * .46, z + .13)]) @ q.T
            m.quad(*v, P, color='#8f897a')
    m.box(0, 0, .9, w * .88, w * .88, 1.2, P, color='#4a4740', skip='TB')
    m.box(0, 0, 2.1, w, w, h - 2.1, P, color=c, bevel=.05)
    m.lathe([(w * .46, h), (w * .40, h + .35), (w * .42, h + .95)], P, n=28, color=c)
    m.lathe([(w * .39, h + .95), (w * .37, h + .35), (w * .37, h + .3)], P, n=28, color='#77725f')
    m.lathe([(w * .42, h + .95), (w * .39, h + .95)], P, n=28, color=d)
    m.cyl(0, 0, h + .3, w * .38, .01, P, n=28, caps='T', color='#23241f')
    for i in range(6):            # fan blades
        t = i * PI / 3
        R = rotz(t) @ rotx(.35)
        v = np.array([(.15, -.16, 0), (w * .35, -.13, 0), (w * .35, .13, 0), (.15, .16, 0)]) @ R.T + (0, 0, h + .55)
        m.quad(*v, P, color='#9aa0a3'); m.quad(*v[::-1], P, color='#9aa0a3')
    m.cyl(0, 0, h + .35, .22, .5, P, n=12, color='#6d7276', caps='T')
    for s in (-.16, .16):
        m.beam((-w * .5, s, h + 1.0), (w * .5, s, h + 1.0), .08, .10, P, color='#5e6266')
    m.box(0, 0, h + 1.0, .42, .42, .5, P, color='#5e6266')
    for s in (-.22, .22):         # ladder
        m.box(w / 2 + .12, s, .3, .04, .04, h + 1.0, P, color='#e0b21e', skip='B')
    for i in range(12):
        m.box(w / 2 + .12, 0, .5 + i * .32, .03, .44, .03, P, color='#e0b21e', skip='EW')
    return m


def pipe(m, path, r=.16, color='#1f9a78', flanges=True):
    m.tube(path, r, 'paint', n=10, color=color)
    if flanges:
        for i in (0, -1):
            a = np.array(path[i], float)
            b = np.array(path[1 if i == 0 else -2], float)
            d = (b - a) / np.linalg.norm(b - a)
            m.tube([a, a + d * .06], r * 1.35, 'paint', n=10, color=color)


def chiller(L=4.6, w=1.7):
    """Water-cooled screw chiller: evaporator and condenser shells, compressor, control panel."""
    m = MB('chiller')
    P, c = 'paint', '#cfd6d9'
    Rx = roty(PI / 2)
    for y, z, r in ((-.42, .62, .40), (.42, .62, .40)):
        m.cyl(-L / 2, y, z, r, L, P, n=20, R=Rx, color=c)
        for x in (-L / 2 - .12, L / 2 - .02):
            m.cyl(x, y, z, r * 1.12, .14, P, n=20, R=Rx, color='#5b7f95')
        for x in (-L * .32, L * .32):
            m.box(x, y, 0, .14, .72, .35, P, color='#4c5156', skip='B')
    m.cyl(-L * .30, 0, 1.38, .33, L * .42, P, n=18, R=Rx, color='#5b7f95')
    m.cyl(L * .12, 0, 1.38, .25, .45, P, n=16, R=Rx, color='#7a8287')
    m.tube([(-L * .2, 0, 1.68), (-L * .2, 0, 1.95), (0, .3, 1.95), (.25, .42, 1.0)], .10, P, n=8, color='#5b7f95')
    m.tube([(L * .18, 0, 1.6), (L * .30, -.1, 1.72), (L * .34, -.42, 1.0)], .09, P, n=8, color='#5b7f95')
    m.box(L * .30, -.86, .75, 1.0, .28, 1.15, P, color='#e6e8e8', bevel=.02)
    m.box(L * .30, -1.005, 1.40, .42, .012, .28, 'paint_gloss', color='#0f1a26', skip='N')
    m.box(L * .30 - .35, -1.006, 1.52, .06, .012, .06, P, color='#36d26a', skip='N')
    for y in (-.62, -.24):
        m.tube([(L / 2 + .1, y, .62), (L / 2 + .55, y, .62), (L / 2 + .55, y, 1.6)], .11, P, n=8, color='#2f7fb5')
    for y in (.24, .62):
        m.tube([(L / 2 + .1, y, .62), (L / 2 + .55, y, .62), (L / 2 + .55, y, 1.6)], .11, P, n=8, color='#1f9a78')
    return m


def ahu(L=4.2, w=1.8, h=1.9):
    """Air handling unit: panelled sections on a dark base with doors, handles and a duct collar."""
    m = MB('ahu')
    P, c, f = 'paint', '#dfe2e2', '#5f666b'
    m.box(0, 0, 0, L, w, .14, P, color='#33363a', skip='B')
    m.box(0, 0, .14, L, w, h - .14, P, color=c)
    k = 4
    for i in range(k + 1):
        x = -L / 2 + L * i / k
        for s in (-1, 1):
            m.box(x, s * w / 2, .14, .06, .05, h - .14, P, color=f)
        m.box(x, 0, h - .03, .06, w, .06, P, color=f)
    for s in (-1, 1):
        for z in (.14, h - .06):
            m.box(0, s * w / 2, z, L, .05, .06, P, color=f)
    for i in (0, 2, 3):
        x = -L / 2 + L * (i + .82) / k
        for z in (.55, 1.35):
            m.box(x, -w / 2 - .05, z, .04, .06, .16, P, color='#1b1c1f')
        m.cyl(-L / 2 + L * (i + .5) / k, -w / 2 - .02, 1.25, .11, .03, 'paint_gloss', n=12, R=rotx(PI / 2), color='#141a20')
    m.box(-L * .30, 0, h, .9, .8, .35, P, color='#aeb4b8', skip='B')
    for i in range(7):
        m.box(L / 2 + .02, 0, .4 + i * .18, .04, w * .8, .03, P, color=f)
    return m


def condenser(w=1.0):
    m = MB('condenser')
    m.box(0, 0, .1, w, .9, 1.25, 'paint', color='#dcdedc', bevel=.03)
    m.cyl(0, 0, 1.35, .36, .05, 'paint', n=16, color='#2c2f33')
    m.box(0, -.456, .25, w * .8, .012, .9, 'paint', color='#8a8f92', skip='N')
    return m


def blue_duct(m, path, w=1.1, h=.8, color='#2f9fd0'):
    """Bright blue insulated roof duct with ribs."""
    for a, b in zip(path[:-1], path[1:]):
        m.beam(a, b, w, h, 'paint', color=color)
        a, b = np.array(a, float), np.array(b, float)
        l = np.linalg.norm(b - a)
        for i in range(int(l / 1.5) + 1):
            p = a + (b - a) / l * min(l, i * 1.5)
            q = p + (b - a) / l * .06
            m.beam(tuple(p), tuple(q), w * 1.08, h * 1.1, 'paint', color='#1f7fae')


def water_tank(w=6.0, d=3.0, h=2.4, z=2.2):
    """Panelled steel tank on a frame, as on the north parapet."""
    m = MB('water_tank')
    for sx in (-1, 0, 1):
        for sy in (-1, 1):
            m.box(sx * w * .45, sy * d * .42, 0, .16, .16, z, 'steel_white', skip='TB')
    m.box(0, 0, z - .15, w + .2, d + .2, .15, 'steel_white')
    m.box(0, 0, z, w, d, h, 'paint', color='#c5c8c8', skip='B')
    for i in range(int(w) + 1):
        for s in (-1, 1):
            m.box(-w / 2 + i, s * d / 2, z, .05, .06, h, 'paint', color='#8f9496', skip='B')
    for k in range(3):
        for s in (-1, 1):
            m.box(0, s * d / 2, z + k * h / 2, w, .06, .05, 'paint', color='#8f9496')
            m.box(s * w / 2, 0, z + k * h / 2, .06, d, .05, 'paint', color='#8f9496')
    return m


def generator(L=5.0, w=1.9, h=2.3):
    """Acoustic diesel generator set."""
    m = MB('generator')
    P = 'paint'
    m.box(0, 0, .0, L, w, .25, P, color='#2b2d30', skip='B')
    m.box(0, 0, .25, L, w, h - .25, P, color='#d9dbd6', bevel=.05)
    for x in (-L * .3, 0, L * .3):
        for i in range(8):
            m.box(x, -w / 2 - .01, .6 + i * .14, L * .24, .03, .05, P, color='#6d7276', skip='N')
    m.tube([(L * .35, 0, h), (L * .35, 0, h + .6), (L * .42, 0, h + .85)], .10, P, n=8, color='#7a4a34')
    return m


def solar_array(m, x, y, z, nx=6, ny=2, rz=0.0, tilt=.18):
    k = MB()
    pw, ph = 1.1, 2.0
    R = rotx(tilt)
    for i in range(nx):
        for j in range(ny):
            q = np.array([(0, 0, 0), (pw * .985, 0, 0), (pw * .985, ph * .985, 0), (0, ph * .985, 0)]) + ((i - nx / 2) * pw, (j - ny / 2) * ph, 0)
            k.quad(*(q @ R.T + (0, 0, .75)), 'solar', uvs=[(0, 0), (1, 0), (1, 1), (0, 1)])
    a = np.array([(-nx * pw / 2, -ny * ph / 2, -.02), (nx * pw / 2, -ny * ph / 2, -.02), (nx * pw / 2, ny * ph / 2, -.02), (-nx * pw / 2, ny * ph / 2, -.02)]) @ R.T + (0, 0, .75)
    k.quad(*a[::-1], 'metal_grey')
    for i in range(0, nx + 1, 3):
        for yy in (-ny * ph * .35, ny * ph * .35):
            zz = .73 + yy * math.sin(tilt)
            k.box((i - nx / 2) * pw, yy, 0, .06, .06, zz, 'metal_grey', skip='TB')
    m.stamp(k, x, y, z, rz)


# ------------------------------------------------------------- site
def boom_barrier(arm=3.6):
    m = MB('boom_barrier')
    m.box(0, 0, 0, .34, .30, 1.05, 'paint', color='#e0701f', bevel=.02)
    m.box(0, 0, 1.05, .36, .32, .04, 'paint', color='#2c2e33')
    n = 9
    for i in range(n):
        m.box(.17 + arm * (i + .5) / n, -.19, .90, arm / n, .05, .10, 'paint', color='#d62f2b' if i % 2 else '#f1f0ec', skip='EW' if i < n - 1 else 'W')
    m.box(arm + .25, -.19, 0, .06, .06, .92, 'paint', color='#8d9196', skip='B')
    m.box(-.9, .1, 0, .28, .25, 1.25, 'paint', color='#33363a', bevel=.02)      # ticket / FASTag post
    m.box(-.9, -.03, .85, .18, .012, .22, 'paint_gloss', color='#12304a', skip='N')
    return m


def car(style='hatch'):
    """Low-poly car, about 4 m, nose towards +y. Body = 'car_paint' (white, tint it per instance), the rest 'paint_gloss'."""
    m = MB('car')
    suv = style == 'suv'
    zz = 1.12 if suv else 1.0
    st = [  # y, half width, bottom, shoulder height, top height of the lower body
        (2.02, .62, .32, .55, .60), (1.90, .78, .24, .62, .70), (1.35, .84, .20, .70, .86), (.80, .86, .20, .74, .94),
        (-.2, .87, .20, .78, .97), (-1.35, .86, .20, .80, .98), (-1.86, .80, .28, .80, .97), (-1.98, .70, .36, .76, .90)]
    V, F = [], []
    for y, w, b, s, t in st:
        b, s, t = b * (1.15 if suv else 1), s * zz, t * zz
        V += [(-w * .92, y, b), (-w, y, (b + s) * .5), (-w, y, s), (-w * .88, y, t), (w * .88, y, t), (w, y, s), (w, y, (b + s) * .5), (w * .92, y, b)]
    k = 8
    for i in range(len(st) - 1):
        for j in range(k):
            l = (j + 1) % k
            F.append((i * k + j, i * k + l, (i + 1) * k + l, (i + 1) * k + j))
    m.add(V, F, 'car_paint', smooth=True)
    m.poly(V[:k][::-1], 'car_paint')
    m.poly(V[-k:], 'car_paint')
    b, h = .97 * zz - .03, (1.72 if suv else 1.50)
    fy, ry = .92, (-1.88 if suv else -1.55)
    lo = [(-.77, fy), (.77, fy), (.77, ry), (-.77, ry)]
    hi = [(-.60, .10), (.60, .10), (.60, ry + (.18 if suv else .55)), (-.60, ry + (.18 if suv else .55))]
    for i in range(4):
        j = (i + 1) % 4
        m.quad((*lo[j], b), (*lo[i], b), (*hi[i], h - .05), (*hi[j], h - .05), 'paint_gloss', color='#14181c')
    m.prism([(x * 1.02, y) for x, y in hi], h - .06, h, 'car_paint', caps='T')
    for s in (-1, 1):
        for y in (.10, -.72):
            y1 = y
            m.beam((s * .765, y1 - .02 + (.35 if y > 0 else 0), b), (s * .612, y1, h - .04), .06, .05, 'car_paint', skip_ends=True)
        for y in (1.28, -1.28):
            R = roty(PI / 2)
            m.cyl(s * .80 - .10, y, .32, .32, .20, 'paint_gloss', n=14, R=R, color='#17181a')
            m.cyl(s * .80 - .10 - .005 if s < 0 else s * .80 + .10, y, .32, .19, .008, 'paint_gloss', n=10, R=R, color='#a9adb1')
        m.box(s * .56, 1.975, .56 * zz, .32, .10, .12, 'paint_gloss', color='#f4f6f8', skip='S')
        m.box(s * .62, -1.945, .66 * zz, .24, .10, .14, 'paint_gloss', color='#b01818', skip='N')
        m.box(s * .93, .62, .95 * zz, .14, .10, .10, 'paint_gloss', color='#17181a')
    m.box(0, 2.0, .36, .9, .06, .14, 'paint_gloss', color='#17181a', skip='S')
    return m


def auto_rickshaw():
    """Green and yellow Bengaluru auto, nose towards +y."""
    m = MB('auto')
    P = 'paint_gloss'
    g, y_, k = '#1f7a3f', '#f0b81e', '#17181a'
    V = []
    st = [(1.28, .16, .35, .80), (1.10, .34, .28, 1.0), (.55, .60, .25, .95), (.50, .62, .25, .62), (-.35, .64, .25, .62), (-.40, .64, .25, 1.0), (-1.25, .62, .30, 1.02)]
    for y, w, b, t in st:
        V += [(-w, y, b), (-w, y, t), (w, y, t), (w, y, b)]
    F = [(i * 4 + j, i * 4 + (j + 1) % 4, (i + 1) * 4 + (j + 1) % 4, (i + 1) * 4 + j) for i in range(len(st) - 1) for j in range(4)]
    m.add(V, F, P, color=g)
    m.poly(V[:4][::-1], P, color=g); m.poly(V[-4:], P, color=g)
    m.prism([(-.62, -1.25), (.62, -1.25), (.62, .55), (.42, .86), (-.42, .86), (-.62, .55)], 1.55, 1.72, P, color=y_)
    m.quad((.55, .92, 1.0), (-.55, .92, 1.0), (-.44, .84, 1.56), (.44, .84, 1.56), P, color='#20282c')
    m.quad((-.62, -1.24, 1.0), (.62, -1.24, 1.0), (.62, -1.24, 1.56), (-.62, -1.24, 1.56), P, color=y_)
    for s in (-1, 1):
        m.box(s * .60, .55, .9, .05, .05, .68, P, color=k); m.box(s * .60, -.38, .9, .05, .05, .68, P, color=k)
        q = [(s * .625, -1.24, 1.0), (s * .625, -.40, 1.0), (s * .625, -.40, 1.56), (s * .625, -1.24, 1.56)]
        m.quad(*(q if s > 0 else q[::-1]), P, color=y_)
        m.cyl(s * .58 - .06, -.95, .22, .22, .12, P, n=12, R=roty(PI / 2), color=k)
    m.cyl(-.05, 1.05, .22, .22, .10, P, n=12, R=roty(PI / 2), color=k)
    m.box(0, -.55, .62, 1.1, .45, .12, P, color=k)
    return m


def scooter():
    m = MB('scooter')
    P, k = 'paint_gloss', '#17181a'
    for y in (.62, -.60):
        m.cyl(-.05, y, .24, .24, .10, P, n=12, R=roty(PI / 2), color=k)
    m.box(0, -.45, .35, .30, .85, .38, P, color='#8c2f39', bevel=.06)
    m.box(0, -.40, .73, .28, .75, .09, P, color=k, bevel=.03)
    m.box(0, .15, .28, .30, .45, .06, P, color='#33363a')
    m.beam((0, .42, .35), (0, .52, .98), .34, .10, P, color='#8c2f39')
    m.beam((-.32, .45, 1.02), (.32, .45, 1.02), .05, .05, P, color=k)
    m.box(0, .56, .86, .16, .08, .12, P, color='#f4f6f8')
    return m


def person(pose='stand', style=0):
    """Neutral stylised figure, about 1.7 m, faces -y, under 400 tris, single material 'person' (COLOR_0)."""
    m = MB('person')
    top, bot, hair, skin, shoe, long_ = [
        ('#d9d6cf', '#3d4350', '#231d1a', '#b98a68', '#2a2a2c', 0),
        ('#7d4a78', '#c9b48e', '#1d1917', '#a87a58', '#6b5238', 1),
        ('#3f6a78', '#565049', '#2b2320', '#c79a77', '#e3e1dc', 0),
        ('#23262b', '#23262b', '#1d1917', '#a87a58', '#17181a', 0)][style % 4]
    M = 'person'

    def loft(rs, n, col, caps=False):
        V = [(cx + rx * math.cos(a), cy + ry * math.sin(a), z) for cx, cy, z, rx, ry in rs for a in np.linspace(0, 2 * PI, n + 1)[:-1]]
        F = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(rs) - 1) for j in range(n)]
        m.add(V, F, M, color=col, smooth=True)

    def limb(pts, radii, n, col):
        P = [np.array(p, float) for p in pts]
        V = []
        for i, p in enumerate(P):              # mitred joint, so knees and elbows do not gap
            d = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)])
            d = d / np.linalg.norm(d)
            s = np.cross(d, [0, 1, 0] if abs(d[1]) < .9 else [1, 0, 0]); s /= np.linalg.norm(s)
            u = np.cross(s, d)
            V += [p + radii[i] * (math.cos(a) * s + math.sin(a) * u) for a in np.linspace(0, 2 * PI, n + 1)[:-1]]
        F = [(i * n + (j + 1) % n, i * n + j, (i + 1) * n + j, (i + 1) * n + (j + 1) % n)[::-1] for i in range(len(P) - 1) for j in range(n)]
        m.add(V, F, M, color=col, smooth=True)
    sit = pose == 'sit'
    hip = .50 if sit else .90
    dz = hip - .90
    # torso
    tz = lambda z: z + dz
    if long_ and not sit:
        loft([(0, 0, .52, .21, .16), (0, 0, .90, .17, .125), (0, 0, 1.08, .14, .10), (0, 0, 1.28, .175, .115), (0, 0, 1.42, .16, .09), (0, 0, 1.47, .055, .055)], 8, top)
    else:
        loft([(0, 0, tz(.84), .165, .12), (0, 0, tz(1.06), .15, .105), (0, 0, tz(1.28), .19, .118), (0, 0, tz(1.42), .175, .09), (0, 0, tz(1.47), .055, .055)], 8, top)
    loft([(0, 0, tz(1.45), .05, .05), (0, -.01, tz(1.55), .05, .05)], 6, skin)
    m.ellipsoid(0, -.015, tz(1.63), .078, .095, .115, M, n=8, m=5, color=skin)
    # hair: cap over the back of the head
    loft([(0, .035, tz(1.56 if not long_ else 1.44), .082, .075), (0, .025, tz(1.67), .088, .092), (0, .005, tz(1.735), .06, .07), (0, .005, tz(1.755), .005, .005)], 7, hair)
    # legs
    for s in (-1, 1):
        x = s * .085
        if pose == 'walk':
            f = s * .24
            k, a = (x, -f * .75 - .03, .50), (x, -f * 1.25 + (.10 if s < 0 else 0), .09 if s > 0 else .14)
        elif sit:
            k, a = (x, -.42, hip + .02), (x, -.44, .09)
        else:
            k, a = (x, -.01, .48), (x, 0, .08)
        limb([(x, 0, hip), k, a], [.085, .062, .045], 6, bot)
        m.box(a[0], a[1] - .055, a[2] - .08, .085, .235, .075, M, color=shoe, skip='')
        # arms
        sh = (s * .20, 0, tz(1.40))
        if pose == 'walk':
            el, ha = (s * .235, s * .11, 1.14), (s * .22, s * .14 - .12, .92)
        elif sit:
            el, ha = (s * .235, -.06, tz(1.13)), (s * .13, -.30, tz(1.02))
        elif style % 2 == 0 and s > 0:
            el, ha = (s * .235, -.02, tz(1.14)), (s * .10, -.24, tz(1.24))      # looking at a phone
        else:
            el, ha = (s * .235, .02, tz(1.14)), (s * .225, -.04, tz(.88))
        if style == 3:
            limb([sh, el, ha], [.055, .042, .030], 5, top)
        else:
            limb([sh, el], [.055, .042], 5, top)
            limb([(np.array(sh) * .12 + np.array(el) * .88), el, ha], [.036, .038, .028], 5, skin)
        m.box(ha[0], ha[1], ha[2] - .07, .05, .05, .08, M, color=skin)
    if style == 1 and not sit:   # shopping bag
        m.box(-.29, -.02, .52, .10, .30, .32, M, color='#c9772e')
    return m


# ------------------------------------------------------------- greenery and street
def tree(seed=0, h=9.0, spread=3.6, mat='leaves_tree'):
    """Broad rain-tree style street tree from soft leaf cards."""
    m = MB('tree')
    r = random.Random(seed)
    th = h * .36
    k = '#5d4b3c'
    top = []
    m.tube([(0, 0, 0), (r.uniform(-.15, .15), r.uniform(-.15, .15), th * .6), (0, 0, th)], .20, 'paint', n=7, color=k, caps=False)
    for i in range(5):
        a = i * 2 * PI / 5 + r.uniform(-.3, .3)
        d = spread * r.uniform(.42, .62)
        p = (d * math.cos(a), d * math.sin(a), h * r.uniform(.56, .70))
        m.tube([(0, 0, th * .9), (p[0] * .5, p[1] * .5, (th + p[2]) * .5 + .2), p], .08, 'paint', n=5, color=k, caps=False)
        top.append((p, spread * r.uniform(.46, .58)))
    top.append(((0, 0, h * .80), spread * .62))
    for (x, y, z), s in top:
        S = []
        for i in range(13):
            a, e = r.uniform(0, 2 * PI), r.uniform(-.35, 1.25)
            px, py, pz = x + s * .55 * math.cos(a) * math.cos(e), y + s * .55 * math.sin(a) * math.cos(e), z + s * .5 * math.sin(e)
            w = s * r.uniform(1.0, 1.4)
            S.append((px, py, pz - w * .5, w, w, r.uniform(0, PI), r.uniform(-1.1, 1.1)))
        cards(m, mat, x, y, z - s * .5, S, up=.5)
    return m


def palm(seed=0, h=7.0):
    m = MB('palm')
    r = random.Random(seed)
    m.tube([(0, 0, 0), (.12, .05, h * .5), (.1, .15, h)], .15, 'paint', n=7, color='#8b7d6a', caps=False)
    S = []
    for i in range(14):
        a = i * 2 * PI / 14 + r.uniform(-.15, .15)
        S.append((.1 + .1 * math.cos(a), .15 + .1 * math.sin(a), h - .1, 1.1, 2.7, a - PI / 2, -r.uniform(.7, 1.75)))
    cards(m, 'leaves_palm', .1, .15, h - 1.2, S, up=.6)
    return m


def shrub(seed=0, r_=.8):
    """Clipped round shrub."""
    m = MB('shrub')
    r = random.Random(seed)
    m.ellipsoid(0, 0, r_ * .8, r_ * .82, r_ * .82, r_ * .8, 'paint', n=8, m=5, color='#2f4a1c')
    S = []
    for i in range(22):
        a, e = i * 2.4, math.asin(min(1, .02 + i / 22))
        n = (math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e))
        up = np.array((-n[2] * math.cos(a), -n[2] * math.sin(a), math.cos(e)))
        c = np.array(n) * r_ * .84 + (0, 0, r_ * .8) - up * r_ * .5
        S.append((*c, r_ * 1.15, r_ * 1.0, a + PI / 2, -e))
    cards(m, 'leaves_hedge', 0, 0, r_ * .5, S)
    return m


def street_light(h=8.0):
    m = MB('street_light')
    m.cyl(0, 0, 0, .09, h, 'paint', n=8, r2=.05, color='#8d9196', caps='')
    m.beam((0, 0, h - .1), (0, -1.6, h + .15), .06, .06, 'paint', color='#8d9196')
    m.box(0, -1.75, h + .10, .22, .6, .08, 'paint', color='#6d7276')
    m.box(0, -1.75, h + .085, .16, .5, .012, 'light_warm', skip='T')
    return m


def bollard():
    m = MB('bollard')
    m.box(0, 0, 0, .20, .20, .85, 'paint', color='#33363a', skip='B')
    m.box(0, 0, .85, .18, .18, .20, 'light_gold', skip='B')
    m.box(0, 0, 1.05, .22, .22, .04, 'paint', color='#33363a')
    return m


def cafe_umbrella():
    m = MB('cafe_umbrella')
    m.cyl(0, 0, 0, .025, 2.5, 'paint', n=6, color='#8d9196', caps='')
    m.cyl(0, 0, 2.15, 1.5, .5, 'paint', n=8, r2=.03, color='#a5292f', smooth=False, caps='B')
    return m
