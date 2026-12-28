"""Facade toolkit for the real building: flat cassette panels, blade louvres, wraps with clipped blossoms, wordmarks, fin walls."""
import json
import math
import os
import numpy as np
import bpy
from lib import materials as M
from lib.mb import MB, rotz, rotx, tess, ccw

HERE = os.path.dirname(os.path.abspath(__file__))
KN = json.load(open(os.path.join(HERE, 'kannada.json')))
PI = math.pi
DARK, LOUV, FRAME = '#1f2528', '#23292c', '#2b3033'
_font = {}


def font(name):
    if name not in _font:
        _font[name] = bpy.data.fonts.load('C:/Windows/Fonts/' + name)
    return _font[name]


def text_mb(s, mat='em_sign', depth=.06, spacing=1.0, f='GOTHICB.TTF', bold=0.0, res=3):
    """Text of cap size 1 as MB in local (x, -y out, z up), left edge at 0; returns (mb, width)."""
    cu = bpy.data.curves.new('t', 'FONT')
    cu.body, cu.size, cu.extrude, cu.offset, cu.resolution_u, cu.space_character = s, 1.0, 0, bold, res, spacing
    cu.font = font(f)
    ob = bpy.data.objects.new('t', cu); bpy.context.scene.collection.objects.link(ob)
    me = ob.to_mesh()
    V = np.zeros(len(me.vertices) * 3); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3)
    F = [tuple(p.vertices) for p in me.polygons]
    ob.to_mesh_clear(); bpy.data.objects.remove(ob); bpy.data.curves.remove(cu)
    x0, x1 = V[:, 0].min(), V[:, 0].max()
    V = np.stack([V[:, 0] - x0, np.zeros(len(V)), V[:, 1]], 1)
    a = V[F[0][0]], V[F[0][1]], V[F[0][2]]
    if np.cross(a[1] - a[0], a[2] - a[0])[1] > 0:
        F = [f[::-1] for f in F]
    m = MB('t'); m.add(V, F, mat)
    return m, x1 - x0


def kannada_mb(key, mat='em_sign'):
    m, w = MB('kn'), 0
    for g in KN[key]:
        pts, tri = tess([ccw(g[0])] + [ccw(h)[::-1] for h in g[1:]])
        m.add([(p[0], 0, p[1]) for p in pts], tri, mat)
        w = max(w, max(p[0] for p in g[0]))
    return m, w


def clip(poly, s0, s1, z0, z1):
    """Sutherland-Hodgman against the panel rectangle; points carry (s, z, v)."""
    for ax, lim, sg in ((0, s0, 1), (0, s1, -1), (1, z0, 1), (1, z1, -1)):
        out = []
        for i in range(len(poly)):
            a, b = poly[i], poly[(i + 1) % len(poly)]
            ia, ib = (a[ax] - lim) * sg >= 0, (b[ax] - lim) * sg >= 0
            if ia:
                out.append(a)
            if ia != ib:
                t = (lim - a[ax]) / (b[ax] - a[ax])
                out.append(tuple(a[k] + (b[k] - a[k]) * t for k in range(3)))
        poly = out
        if not poly:
            return []
    return poly


class Face:
    """Straight wall a -> b in plan, outside on the RIGHT. `conv` maps a natural coordinate (e or n) to metres along the wall."""

    def __init__(self, m, a, b, conv=None):
        self.m = m
        self.a = np.array(a, float)
        v = np.array(b, float) - self.a
        self.len = float(np.linalg.norm(v))
        self.t = v / self.len
        self.n = np.array([self.t[1], -self.t[0]])
        self.rz = math.atan2(self.t[1], self.t[0])
        self.s = conv or (lambda x: x)

    def on(self, m):
        f = Face.__new__(Face); f.__dict__.update(self.__dict__); f.m = m
        return f

    def p(self, s, d, z):
        q = self.a + self.t * s + self.n * d
        return (q[0], q[1], z)

    def quad(self, s0, s1, z0, z1, d, mat, **k):
        p = self.p
        self.m.quad(p(s0, d, z0), p(s1, d, z0), p(s1, d, z1), p(s0, d, z1), mat, **k)

    def box(self, s0, s1, z0, z1, d, mat, back=0.0, color=None, skip='', front=None):
        """skip letters: F(ront) L R T B"""
        p, m = self.p, self.m
        k = dict(color=color)
        if 'F' not in skip: m.quad(p(s0, d, z0), p(s1, d, z0), p(s1, d, z1), p(s0, d, z1), front or mat, **k)
        if 'L' not in skip: m.quad(p(s0, back, z0), p(s0, d, z0), p(s0, d, z1), p(s0, back, z1), mat, **k)
        if 'R' not in skip: m.quad(p(s1, d, z0), p(s1, back, z0), p(s1, back, z1), p(s1, d, z1), mat, **k)
        if 'T' not in skip: m.quad(p(s0, d, z1), p(s1, d, z1), p(s1, back, z1), p(s0, back, z1), mat, **k)
        if 'B' not in skip: m.quad(p(s0, back, z0), p(s1, back, z0), p(s1, d, z0), p(s0, d, z0), mat, **k)

    # ---- the five facade ingredients; natural coordinates, x0/x1 = extra metres beyond the ends (mitred corners)
    def panel(self, u0, u1, z0, z1, d, kind='L', x0=0.0, x1=0.0, lip=True, gap=.03):
        s0, s1 = self.s(u0), self.s(u1)
        s0, s1 = (min(s0, s1) - x0, max(s0, s1) + x1)
        g0, g1 = (0 if x0 else gap), (0 if x1 else gap)
        mat = 'x_clad_blue' if kind == 'L' else 'x_clad_taupe'
        self.box(s0 + g0, s1 - g1, z0 + .04, z1 - .04, d, mat)
        if lip:                                    # overlapping drip flashings under every cassette (ext54)
            k = max(1, round((s1 - s0) / 1.25)); w = (s1 - s0) / k
            for i in range(k):
                h = .05 if i % 2 else .10
                self.box(s0 + i * w + .02, s0 + (i + 1) * w - .02, z0 + .04 - h, z0 + .04, d + .035, 'paint', back=d - .10, color=LOUV, skip='T')

    def louvre(self, u0, u1, z0, z1, d=.42, pitch=.46, w=.10, back=.02, col=LOUV):
        s0, s1 = sorted((self.s(u0), self.s(u1)))
        self.quad(s0, s1, z0, z1, back, 'paint', color='#15191b')
        k = max(2, round((s1 - s0) / pitch))
        for i in range(k):
            c = s0 + (i + .5) * (s1 - s0) / k
            self.box(c - w / 2, c + w / 2, z0 - .06, z1, d, 'paint', back=back, color=col, skip='T')

    def wrap(self, u0, u1, z0, z1, d, mat='em_wrap', joints=(), blossoms=(), x0=0.0, x1=0.0, seams=0):
        """Printed wrap or light box. joints: natural coordinates of dark gaps between canvases; seams: faint verticals per canvas."""
        s0, s1 = sorted((self.s(u0), self.s(u1)))
        s0 -= x0; s1 += x1
        self.box(s0, s1, z0, z1, d, mat, skip='F')
        js = sorted([s0] + [self.s(j) for j in joints] + [s1])
        for a, b in zip(js[:-1], js[1:]):
            a1, b1 = a + (.05 if a > s0 else 0), b - (.05 if b < s1 else 0)
            self.quad(a1, b1, z0, z1, d, mat)
            for i in range(1, seams):
                c = a1 + (b1 - a1) * i / seams
                self.quad(c - .018, c + .018, z0 + .05, z1 - .05, d + .004, 'paint', color='#3b0a42')
        for j in js[1:-1]:
            self.quad(j - .05, j + .05, z0, z1, d - .04, 'paint', color='#120d14')
        for a, b, c0, c1 in ((s0, s1, z0 - .05, z0), (s0, s1, z1, z1 + .05)):       # slim frame
            self.box(a, b, c0, c1, d + .02, 'paint', back=d - .12, color=FRAME)
        for i, (u, z, r, rot) in enumerate(blossoms):
            self.blossom(self.s(u), z, r, d + .012, rot, (s0 + .02, s1 - .02, z0 + .02, z1 - .02), i)

    def petal(self, s, z, L, W, an, d, col, rect=None, r0=0.0):
        """Pointed lens-shaped petal starting r0 from (s, z)."""
        ca, sa = math.cos(an), math.sin(an)
        up = [(u, .5 * W * math.sin(PI * u ** .82) ** .85) for u in np.linspace(0, 1, 9)]
        pr = up + [(u, -w) for u, w in up[-2:0:-1]]
        P = [(s + (r0 + u * L) * ca - w * sa, z + (r0 + u * L) * sa + w * ca, u) for u, w in pr]
        if sum(P[i][0] * P[(i + 1) % len(P)][1] - P[(i + 1) % len(P)][0] * P[i][1] for i in range(len(P))) < 0:
            P = P[::-1]
        if rect:
            P = clip(P, *rect)
        if len(P) < 3:
            return
        self.m.add([self.p(a, d, b) for a, b, _ in P], [tuple(range(len(P)))], 'em_petal', uvs=[((col + .5) / 8, min(.98, max(.02, v))) for _, _, v in P])

    def blossom(self, s, z, r, d, rot, rect, seed=0):
        # the wordmark's petal star enlarged: the wraps show its five warm petals, the violet ones vanish into the ground
        for i in range(5):
            self.petal(s, z, r * .80, r * .50, rot + i * math.radians(51.4), d + i * .004, (1, 0, 2, 1, 2)[(i + seed) % 5], rect, r * .16)

    def star(self, s, z, r, d):
        """The petal star of the wordmark: seven petals round an open centre."""
        for i, c in enumerate((3, 4, 5, 5, 7, 7, 5)):
            self.petal(s, z, r * .74, r * .50, math.radians(116 - i * 51.4), d + i * .002, c, None, r * .26)

    def put(self, mb, w, s, z, width, d):
        k = width / w
        p = self.p(s, d, z)
        self.m.stamp(mb, p[0], p[1], z, self.rz, k)

    def logo(self, star, u0, w1, w2, z1, z2, d, kn=False, r=None):
        """star: natural coordinate of the star centre; u0: left edge of the words; w1, w2 widths; z1, z2 baselines."""
        s = self.s(u0)
        if kn:
            a, b = kannada_mb('nexus'), kannada_mb('shantiniketan')
        else:
            a, b = text_mb('nexus', bold=.010), text_mb('SHANTINIKETAN', spacing=1.05)
        self.put(a[0], a[1], s, z1, w1, d + .02)
        self.put(b[0], b[1], s, z2, w2, d + .02)
        r = r or w1 * .165
        self.star(self.s(star), z1 + r * .55, r, d + .015)

    def words(self, t, u0, width, z, d, mat='em_sign'):
        mb, w = text_mb(t, mat)
        self.put(mb, w, self.s(u0), z, width, d)

    def disc(self, u, z, r, d, face='#e9e7e3', ring='#c9c5c0'):
        """Neutral round brand disc: dark drum, light face, a soft ring instead of any logo."""
        s = self.s(u)
        R = rotz(self.rz) @ rotx(PI / 2)
        c = self.p(s, d, z)
        self.m.cyl(c[0], c[1], z, r, .22, 'paint', n=28, caps='', R=R, color=FRAME)
        for rr, dd, col, mat in ((r, .22, ring, 'paint'), (r * .90, .226, face, 'paint')):
            ring = [self.p(s + rr * math.cos(a), d + dd, z + rr * math.sin(a)) for a in np.linspace(0, 2 * PI, 29)[:-1]]
            self.m.poly(ring, mat, color=col)

    def glazing(self, u0, u1, z0, z1, d=.05, mull=1.5, mat='x_glass', rails=(), col=FRAME, frame=.07, dep=.14):
        s0, s1 = sorted((self.s(u0), self.s(u1)))
        self.quad(s0, s1, z0, z1, d, mat)
        k = max(1, round((s1 - s0) / mull))
        for i in range(k + 1):
            c = s0 + (s1 - s0) * i / k
            self.box(c - frame / 2, c + frame / 2, z0, z1, d + dep / 2, 'paint', back=d - dep / 2, color=col, skip='TB')
        for z in (z0, *rails, z1 - .08):
            self.box(s0, s1, z, z + .08, d + dep / 2 + .005, 'paint', back=d - dep / 2, color=col, skip='LR')

    def finwall(self, s0, s1, z0, z1, rows, bays, pitch=.5, col='#b9bfc2', fin='#c3c8ca', depth=.34, over=.25):
        """Car park wall: pale spandrels, dark openings (rows = [(zlo, zhi)], bays = [(s0, s1)]) and full-height fins in front."""
        cuts = sorted({s0, s1, *[c for b in bays for c in b if s0 < c < s1]})
        zs = [z0] + [z for r in rows for z in r] + [z1]
        for a, b in zip(cuts[:-1], cuts[1:]):
            mid = (a + b) / 2
            if any(p <= mid <= q for p, q in bays):
                for lo, hi in zip(zs[0::2], zs[1::2]):
                    self.quad(a, b, lo, hi, 0, 'paint', color=col)
                for lo, hi in rows:                                        # opening: sill, head and dark depth
                    p, m = self.p, self.m
                    m.quad(p(a, 0, lo), p(b, 0, lo), p(b, -1.0, lo), p(a, -1.0, lo), 'paint', color='#7e8487')
                    m.quad(p(a, -1.0, hi), p(b, -1.0, hi), p(b, 0, hi), p(a, 0, hi), 'paint', color='#4a4f52')
                    self.quad(a, b, lo, hi, -1.0, 'paint', color='#191c1e')
            else:
                self.quad(a, b, z0, z1, 0, 'paint', color=col)
        k = max(1, round((s1 - s0) / pitch))
        for i in range(k):
            c = s0 + (i + .5) * (s1 - s0) / k
            self.box(c - .035, c + .035, z0, z1 + over, depth, 'paint', back=.02, color=fin, skip='B')
