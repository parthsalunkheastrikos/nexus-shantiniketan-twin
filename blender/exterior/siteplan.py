"""site.glb: ground, roads, plazas, boundary, planting, street furniture and simplified neighbours.
Sources: refs/exterior2/ext20 (as-built site plan, spot levels), osm.json, unprojected aerials. The ground is ONE constrained
triangulation, every triangle belongs to exactly one surface, so nothing can z-fight."""
import json
import math
import os
import random
import numpy as np
import bpy
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt
from lib import kit_exterior as K
from lib.kit_interior import cards
from lib.mb import MB, tess, ccw, arc_pts
from .xface import Face, PI, text_mb
from .xmat import flatten
from .building import SE, SW, NE, XW, sline, LG, MALL, ROOT

P = 'paint'
OSM = json.load(open(os.path.join(ROOT, 'docs', 'research', 'osm.json'), encoding='utf-8'))
LON0, LAT0 = 77.7282188, 12.9895350                                      # fitted so that the NE corner of the OSM outline is ours
ll = lambda p: ((p[1] - LON0) * 108480, (p[0] - LAT0) * 110600)
NB = {n['wayId']: [ll(p) for p in n['polygon'][:-1]] for n in OSM['neighbours']}


def lerp(xs, ys):
    return lambda x: float(np.interp(x, xs, ys))


sm = lambda t: max(0, min(1, t)) ** 2 * (3 - 2 * max(0, min(1, t)))
# levels measured in the photos: SW lobby -4.2, plaza 0, SE gate -2; road from -5 (west) to -2.6 (east)
z_face = lerp([-140, -95, -68, -50, -17, 17, 25, 50, 62, 90, 140], [-5.2, -4.8, -4.2, -3.6, -.02, -.02, -.7, -2.0, -2.3, -2.8, -3.2])
z_road = lerp([-230, -90, -40, 10, 60, 230], [-6.0, -5.0, -3.4, -2.1, -2.5, -3.8])
road_n = lambda e: -80.5 - .25 * e                                        # centre line of ITPL Main Road


def height(e, n):
    dn = sline(e) - n                                                    # metres south of the facade line
    south = z_face(e) + (z_road(e) - z_face(e)) * sm((dn - 8.5) / 6.6)
    t = sm((n + 48) / 62) if e > 0 else sm((n + 30) / 50)
    return south + (LG - south) * t


def offset_strip(path, w0, w1):
    """Polygon between two offsets (right positive) of a polyline."""
    P_ = [np.array(p, float) for p in path]
    R = []
    for i, p in enumerate(P_):
        d = P_[min(i + 1, len(P_) - 1)] - P_[max(i - 1, 0)]
        d /= np.linalg.norm(d); R.append((p, np.array([d[1], -d[0]])))
    return [tuple(p + n * w0) for p, n in R] + [tuple(p + n * w1) for p, n in R][::-1]


def smooth(pts, k=5):
    out = []
    P_ = [np.array(p, float) for p in pts]
    for i in range(len(P_) - 1):
        a, b, c, d = P_[max(i - 1, 0)], P_[i], P_[i + 1], P_[min(i + 2, len(P_) - 1)]
        for j in range(k):
            t = j / k
            out.append(tuple(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)))
    return out + [tuple(P_[-1])]


ITPL = [(e, road_n(e)) for e in range(-240, 241, 12)]
EAST = smooth([(80, road_n(80) + 9), (80.5, -80), (81.5, -45), (83, 0), (84.5, 50), (86, 110), (88, 185)])
SERV = smooth([(69.5, -56), (70.5, -30), (71, 0), (71, 40), (71, 78)])
WEST = smooth([(-146, road_n(-146) + 9), (-140, -26), (-128, -10), (-111, 1), (-100, 18), (-93, 44), (-87, 72), (-81, 110), (-79, 185)])
bnd = lambda e: sline(e) - 16.6 - .012 * abs(e)                         # compound wall towards the road
DRUM_NE, DRUM_NW = (43.9, 61.7, 11.0), (-54.0, 61.6, 10.0)

# surfaces, highest priority first: (name, polygon, material, colour)
mall_hole = [SW, SE, NE, (-55.21, 47.8), (-75.43, 51.78), (-85.5, 3.21), (-80.35, 2.39), (-79.6, .3)] + arc_pts(-77.19, -9.85, 10.5, math.radians(98), math.radians(326), 24)[1:] + [(XW, -18.0)]
steps_hole = [(-9.1, sline(-9.1) - 8.0), (8.8, sline(8.8) - 8.0), (8.8, sline(8.8) - 15.1), (-9.1, sline(-9.1) - 15.1)]
deck_hole = [(56.6, -14.6), (66.8, -14.6), (66.8, 12.3), (56.6, 12.3)]
ST = [
    ('hole', mall_hole, None, None), ('hole', steps_hole, None, None), ('hole', deck_hole, None, None),
    ('hole', arc_pts(*DRUM_NE, 0, 2 * PI, 40)[:-1], None, None),
    ('median', offset_strip(ITPL, -.7, .7), 'x_grass', None), ('road', offset_strip(ITPL, -9.2, 9.2), 'asphalt', None),
    ('road', offset_strip(EAST, -5.2, 5.2), 'asphalt', None), ('road', offset_strip(WEST, -5.4, 5.4), 'asphalt', None),
    ('serv', offset_strip(SERV, -2.8, 2.8), P, '#a8a097'),
    ('beds', [(9.3, sline(9.3) - 8.6), (44, sline(44) - 8.6), (47, sline(47) - 12), (44, bnd(44) + .2), (9.3, bnd(9.3) + .2)], 'x_grass', None),
    ('beds', [(-9.6, sline(-9.6) - 8.6), (-40, sline(-40) - 8.6), (-46, sline(-46) - 12), (-42, bnd(-42) + .2), (-9.6, bnd(-9.6) + .2)], 'x_grass', None),
    ('fore', [(-46, bnd(-46)), (50, bnd(50)), (50, road_n(50) + 9.2), (-46, road_n(-46) + 9.2)], 'paving', None),
    ('drive', [(-100, -23), (-88, -31), (-67.7, sline(-67.7) - .0), (56.5, sline(56.5)), (68.5, -53), (68.5, -62), (52, sline(52) - 11), (-60, sline(-60) - 12), (-74, -46), (-98, -40)], P, '#b0a99f'),
    ('drive', [(56.5, sline(56.5)), (68.2, -56), (68.2, 78), (56.5, 78)], P, '#aaa49b'),
    ('drive', [(-97, -30), (-84, -26), (-86.5, 3), (-76, 53.5), (-55, 48.5), (57, 47.8), (57, 53.6), (-54, 53.6), (-79, 59), (-90, 24)], P, '#a39e96'),
    ('plaza', [(-46, 53.6), (34, 53.6), (34, 69.5), (-46, 69.5)], 'x_steps', None),
    ('north', [(-79, 59), (-46, 53.6), (72, 53.6), (72, 84), (-79, 84)], P, '#aca69c'),
    ('court', [(56, 86), (74, 86), (74, 110), (56, 110)], P, '#3f7fb2'),
    ('campus', [(-40, 84), (72, 84), (72, 126), (-40, 126)], 'paving', None),
    ('hotel', [(92, -44), (205, -44), (205, 96), (92, 96)], P, '#aba597'),
]


def inside(p, poly):
    x, y = p; c = False
    for i in range(len(poly)):
        (x0, y0), (x1, y1) = poly[i], poly[i - 1]
        if (y0 > y) != (y1 > y) and x < (x1 - x0) * (y - y0) / (y1 - y0) + x0:
            c = not c
    return c


def ground():
    m = MB('site_ground')
    V, E = [], []
    X0, X1, Y0, Y1 = -240, 240, -175, 230

    def ring(poly, seg=7.0):
        k = len(V); pts = []
        for a, b in zip(poly, poly[1:] + poly[:1]):
            n = max(1, int(math.dist(a, b) / seg))
            pts += [(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) for i in range(n)]
        V.extend(pts); E.extend((k + i, k + (i + 1) % len(pts)) for i in range(len(pts)))
    for _, poly, _, _ in ST:
        ring([(min(X1, max(X0, x)), min(Y1, max(Y0, y))) for x, y in poly])
    ring([(X0, Y0), (X1, Y0), (X1, Y1), (X0, Y1)], 30)
    for x in np.arange(X0 + 9, X1, 9.0):                                  # interior points carry the slopes
        for y in np.arange(Y0 + 9, Y1, 9.0):
            if abs(x) < 130 and -100 < y < 90 or (int(x / 9) % 3 == 0 and int(y / 9) % 3 == 0):
                V.append((x + .37, y + .21))
    vo, eo, fo, *_ = delaunay_2d_cdt([Vector(v) for v in V], E, [], 0, 1e-4)
    pts = [(v.x, v.y) for v in vo]
    boxes = [(min(p[0] for p in q), max(p[0] for p in q), min(p[1] for p in q), max(p[1] for p in q)) for _, q, _, _ in ST]
    groups = {}
    for f in fo:
        c = (sum(pts[i][0] for i in f) / 3, sum(pts[i][1] for i in f) / 3)
        key = ('x_grass', None)
        for (nm, q, mat, col), b in zip(ST, boxes):
            if b[0] <= c[0] <= b[1] and b[2] <= c[1] <= b[3] and inside(c, q):
                key = (mat, col); break
        if key[0] is None:
            continue
        a, b_, d = (pts[i] for i in f)
        if (b_[0] - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (b_[1] - a[1]) < 0:
            f = f[::-1]
        groups.setdefault(key, []).append(tuple(f))
    Z = [height(*p) for p in pts]
    for (mat, col), F in groups.items():
        used = sorted({i for f in F for i in f}); mp = {i: k for k, i in enumerate(used)}
        m.add([(*pts[i], Z[i]) for i in used], [tuple(mp[i] for i in f) for f in F], mat, color=col)
    # skirts where the holes meet built edges (steps foot, drop to the lower north side)
    return m


def drape(m, a, b, w, mat, color=None, lift=.02, seg=3.0):
    """Thin line following the ground."""
    L = math.dist(a, b); n = max(1, int(L / seg))
    t = ((b[0] - a[0]) / L, (b[1] - a[1]) / L); q = (t[1] * w / 2, -t[0] * w / 2)
    for i in range(n):
        p = [(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n) for k in (i, i + 1)]
        v = [(p[0][0] + q[0], p[0][1] + q[1]), (p[1][0] + q[0], p[1][1] + q[1]), (p[1][0] - q[0], p[1][1] - q[1]), (p[0][0] - q[0], p[0][1] - q[1])]
        m.quad(*[(x, y, height(x, y) + lift) for x, y in v], mat, color=color)


def kerb(m, path, h=.16, w=.18, colors=('#c9c6bd',), step=1.6):
    """Kerb stones along a path; two colours give the black and yellow or black and white stripes of the photos."""
    k = 0
    for a, b in zip(path[:-1], path[1:]):
        L = math.dist(a, b); n = max(1, round(L / step)) if len(colors) > 1 else 1
        for i in range(n):
            p, q = [(a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n) for j in (i, i + 1)]
            if math.dist(p, q) < .05:
                continue
            z0, z1 = height(*p), height(*q)
            f = Face(m, p, q)
            c = colors[k % len(colors)]; k += 1
            A = lambda s, d, z: f.p(s, d, z)
            l = f.len
            m.quad(A(0, w / 2, z0 - .05), A(l, w / 2, z1 - .05), A(l, w / 2, z1 + h), A(0, w / 2, z0 + h), P, color=c)
            m.quad(A(l, -w / 2, z1 - .05), A(0, -w / 2, z0 - .05), A(0, -w / 2, z0 + h), A(l, -w / 2, z1 + h), P, color=c)
            m.quad(A(0, w / 2, z0 + h), A(l, w / 2, z1 + h), A(l, -w / 2, z1 + h), A(0, -w / 2, z0 + h), P, color=c)


def wall_run(m, path, h, w=.3, color='#d6d3c8', cap='#a9a69c', base=-.4):
    for a, b in zip(path[:-1], path[1:]):
        n = max(1, int(math.dist(a, b) / 6))
        for i in range(n):
            p, q = [(a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n) for j in (i, i + 1)]
            f = Face(m, p, q); z0, z1 = height(*p), height(*q); l = f.len
            for d, s in ((w / 2, 1), (-w / 2, -1)):
                o = [f.p(0, d, z0 + base), f.p(l, d, z1 + base), f.p(l, d, z1 + h), f.p(0, d, z0 + h)]
                m.quad(*(o if s > 0 else o[::-1]), P, color=color)
            m.quad(f.p(0, w / 2 + .03, z0 + h), f.p(l, w / 2 + .03, z1 + h), f.p(l, -w / 2 - .03, z1 + h), f.p(0, -w / 2 - .03, z0 + h), P, color=cap)


def furniture():
    m = MB('site_furniture')
    W, Y, B = '#e8e6df', '#d9a92c', '#26282a'
    # lane marks and kerbs
    off = lambda path, d: [((p[0] + q[0]) / 2, (p[1] + q[1]) / 2) for p, q in zip(offset_strip(path, d, d)[:len(path)], offset_strip(path, d, d)[:len(path)])]
    for d in (-4.95, 4.95):
        L = off(ITPL, d)
        for a, b in zip(L[:-1], L[1:]):
            if abs(a[0]) < 200:
                for t0, t1 in ((.05, .30), (.55, .80)):
                    drape(m, (a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0), (a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1), .15, P, W)
    for d, path in ((-8.9, ITPL), (8.9, ITPL), (-4.9, EAST), (4.9, EAST), (-5.1, WEST), (5.1, WEST)):
        L = off(path, d)
        for a, b in zip(L[:-1], L[1:]):
            if abs(a[0]) < 200:
                drape(m, a, b, .13, P, W)
    for path in (EAST, WEST):
        for a, b in zip(path[:-1], path[1:]):
            drape(m, a, ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), .13, P, W)
    for d in (-.72, .72):
        kerb(m, [p for p in off(ITPL, d) if abs(p[0]) < 190], .20, .16, (B, W), 3.0)
    for d in (-9.3, 9.3):
        kerb(m, [p for p in off(ITPL, d) if abs(p[0]) < 215], .16)
    for d in (-5.3, 5.3):
        kerb(m, off(EAST, d)[2:], .16, .18, (B, Y), 2.4); kerb(m, off(WEST, d)[2:], .16)
    for d in (-2.9, 2.9):
        kerb(m, off(SERV, d), .15, .16, (B, Y), 1.8)
    # speed humps at the drives (ext03, ext05)
    for a, b in (((21.0, sline(21) - 9.4), (24.6, sline(24.6) - 2.6)), ((-22, sline(-22) - 9.4), (-21.4, sline(-21.4) - 1.0)), ((62.6, -27), (68.0, -27))):
        n = 9
        for i in range(n):
            p, q = [(a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n) for j in (i, i + 1)]
            drape(m, p, q, .42, P, Y if i % 2 else B, .045)
    # pale bands in the north plaza (ext34)
    for i in range(9):
        y = 55.2 + i * 1.62
        drape(m, (-45, y), (33, y), .34, P, '#c4c1b8', .015, 8)
    # compound wall with coping, sign wall left of the steps, gate piers; planters along the mall wall
    bw = lambda e0, e1: [(e, bnd(e)) for e in np.linspace(e0, e1, max(2, int(abs(e1 - e0) / 6)))]
    for e0, e1 in ((-42, -20), (-19, -9.6), (9.6, 19), (20, 44)):
        wall_run(m, bw(e0, e1), .85 if abs(e0 + e1) > 40 else 1.75, color='#dfe3dc')
    for e0, e1 in ((-42, -20), (20, 44)):                                                           # dark railing on the low wall
        f = Face(m, (e0, bnd(e0)), (e1, bnd(e1)))
        for i in range(int(f.len / .35)):
            q = f.p(i * .35, 0, 0); m.box(q[0], q[1], height(q[0], q[1]) + .85, .03, .03, .85, P, color='#2c3134', skip='TB')
    for e in (-9.6, 9.6, -19.5, 19.5, 44.4, -42.4):
        y = bnd(e); z = height(e, y); m.box(e, y, z - .3, .62, .62, 2.1, P, color='#dfe0d8'); m.box(e, y, z + 1.8, .30, .30, .32, 'em_step'); m.box(e, y, z + 2.12, .72, .72, .10, P, color='#4a4f52')
    mb, w = text_mb('nexus', 'em_sign', bold=.01); mc, wc = text_mb('SHANTINIKETAN', 'em_sign', spacing=1.05)
    f = Face(m, (-18.6, bnd(-18.6)), (-10.2, bnd(-10.2))); z = height(-14, bnd(-14))
    for t, ww, s, zz, k in ((mb, w, 2.4, .95, 2.9), (mc, wc, 2.4, .5, 3.6)):
        q = f.p(s, .18, 0); m.stamp(t, q[0], q[1], z + zz, f.rz, k / ww)
    # SW and SE vehicle gates: booms, booth, canopy portal (ext40, ext47)
    for x, y, rz in ((-61.0, -45.8, .18), (-55.5, -47.0, .18), (49.5, -61.0, -.25), (55.5, -62.4, -.25), (-93.5, -27.0, 1.2), (69.2, 58.0, 1.57)):
        m.stamp(K.boom_barrier(3.4), x, y, height(x, y), rz)
    for x, y in ((-51.0, -46.3), (46.6, -61.6)):
        z = height(x, y)
        m.box(x, y, z, 2.4, 2.0, 2.5, P, color='#d5d8d6', skip='B'); m.box(x, y, z + 1.0, 2.44, 2.04, .95, 'x_glass', skip='TB'); m.box(x, y, z + 2.5, 3.0, 2.6, .22, 'em_wrap')
    for x0, x1, y0, y1 in ((58, 71.5, -70.8, -73.5),):                                              # curved pink-grey campus portal at the SE junction (ext03)
        path = [(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t - 1.6 * math.sin(PI * t)) for t in np.linspace(0, 1, 7)]
        for a, b in zip(path[:-1], path[1:]):
            z = height(*a); m.beam((*a, z + 4.2), (*b, z + 4.2), 1.1, .7, P, color='#c9a78e'); m.beam((*a, z + 4.62), (*b, z + 4.62), 1.3, .14, P, color='#d9d2c6')
        for p in (path[0], path[3], path[-1]):
            z = height(*p); m.box(p[0], p[1], z - .3, 1.0, 1.0, 4.2, P, color='#b99a83', skip='TB')
    # brand totem at the SW junction (ext38, ext51)
    x, y = -88, -49; z = height(x, y)
    m.box(x, y, z, 1.9, .55, 10.5, 'em_wrap', rz=.5); m.box(x + .1, y - .05, z + 2.8, 1.3, .62, 6.9, P, color='#24272b', rz=.5)
    for i in range(7):
        m.box(x + .1, y - .05, z + 3.3 + i * .88, 1.0, .66, .30, 'em_sign', rz=.5)
    # hedge planters along the south glazing (ext05, ext47)
    for i in range(17):
        e = 24.6 + i * 1.44; yy = sline(e) - 1.45; z = height(e, yy)
        m.box(e, yy, z - .2, 1.2, .62, .72, P, color='#5b6367', rz=-.197, skip='B')
    # street lights
    li = K.street_light(9.0)
    for e in range(-190, 200, 32):
        x, y = e, road_n(e) + 10.4; m.stamp(li, x, y, height(x, y), -.245)
        x, y = e + 14, road_n(e + 14) - 10.4; m.stamp(li, x, y, height(x, y), PI - .245)
    for x, y in EAST[4::6]:
        m.stamp(K.street_light(7.5), x - 6.2, y, height(x - 6.2, y), PI / 2)
    for x, y in WEST[4::6]:
        m.stamp(K.street_light(7.5), x + 6.4, y, height(x + 6.4, y), -PI / 2)
    x, y = 55.5, -61.0; z = height(x, y)                                                             # twin-arm lamp at the SE corner (ext05)
    m.cyl(x, y, z, .10, 9, P, n=8, r2=.06, color='#dfe2e2', caps='')
    for sg in (-1, 1):
        m.beam((x, y, z + 8.9), (x + sg * 1.9, y, z + 9.8), .08, .08, P, color='#dfe2e2'); m.box(x + sg * 2.1, y, z + 9.75, .7, .26, .10, P, color='#dfe2e2')
    # plaza edge: parapet with glass rail and light poles; low wall of the NW basement ramp drum
    for y in (53.6, 69.5):
        wall_run(m, [(-45.5, y), (27.5 if y < 60 else 30, y)], .75, .28, '#cfcbbf')
        for i in range(12):
            x = -44 + i * 6.1; m.box(x, y, LG, .16, .16, 4.2, P, color='#5b5d5c', skip='B'); m.box(x, y, LG + 3.0, .17, .17, 1.15, 'em_canopy', skip='TB')
        f = Face(m, (-45.5, y), (27.5, y)); f.quad(0, f.len, LG + .75, LG + 1.55, 0, 'x_glass_lite')
    cx, cy, r = DRUM_NW
    m.lathe([(r, LG - .2), (r, LG + 1.1), (r - .3, LG + 1.1), (r - .3, LG + .05)], P, n=48, x=cx, y=cy, color='#cfcbbf', smooth=False)
    m.cyl(cx, cy, LG + .03, r - .3, .02, P, n=40, caps='T', color='#6d6c69')
    return m


# ---------------------------------------------------------------- neighbours, muted
def uv_wall(m, poly, z0, z1, mat):
    m.wall(ccw(poly), z0, z1, mat, closed=True)


def neighbours():
    m = MB('site_neighbours')
    g = LG
    def slab(poly, h, mat, top='#bdbcb7', z=g, para=1.0):
        poly = ccw(poly); uv_wall(m, poly, z, z + h, mat); m.prism(poly, z + h - .4, z + h + para, P, caps='T', color=top)
    # Tower C: 16 floors, striped long sides, dark glass west end, red-brown east blade (ext03, ext35)
    q = NB[635917147]; e0, e1 = min(p[0] for p in q), max(p[0] for p in q); n0, n1 = min(p[1] for p in q), max(p[1] for p in q)
    slab([(e0 + 21, n0), (e1 - 6, n0), (e1 - 6, n1), (e0 + 21, n1)], 71, 'tower_office'); slab([(e0, n0 + .6), (e0 + 21, n0 + .6), (e0 + 21, n1 - .6), (e0, n1 - .6)], 71, 'tower_glass')
    slab([(e1 - 6, n0 + 1.5), (e1 - 2.6, n0 + 1.5), (e1 - 2.6, n1 - 1.5), (e1 - 6, n1 - 1.5)], 70, 'tower_glass')
    m.box(e1 - 1.3, (n0 + n1) / 2 - 8, g, 2.6, 13, 77, P, color='#93584a'); m.box(e0 - .6, (n0 + n1) / 2 + 8, g, 2.0, 14, 78, P, color='#93584a')
    for i in range(16):
        for s in (-2, 2):
            m.box(e1 + .02, (n0 + n1) / 2 - 8 + s, g + 4 + i * 4.35, .08, .9, 1.3, P, color='#3d2f2c')
    m.box((e0 + e1) / 2 + 2, (n0 + n1) / 2, g + 72, 30, 15, 4, P, color='#a9a9a5'); m.box((e0 + e1) / 2 + 2, (n0 + n1) / 2, g + 79, 24, 20, .6, P, color='#8f9290')
    m.box((e0 + e1) / 2 + 4, n0 - 5, g, 26, 10, .3, P, color='#b9b3a8'); m.box((e0 + e1) / 2 + 4, n0 - 5, g + 6.4, 26, 10, .7, P, color='#b59f7e')
    for x in (-8, 0, 8, 16):
        m.box(x, n0 - 9, g, .8, .8, 6.4, P, color='#b59f7e', skip='TB')
    # Sheraton Grand: U plan, stepped ends (ext36)
    q = NB[122737531]; slab(q, 8, 'tower_hotel', '#c9c4b8')
    xs = sorted(p[0] for p in q); ys = sorted(p[1] for p in q); x0, x1, y0, y1 = xs[0], xs[-1], ys[0], ys[-1]
    slab([(x0 + 3, y0 + 2), (x1 - 2, y0 + 2), (x1 - 2, y0 + 25), (x0 + 3, y0 + 25)], 34, 'tower_hotel', '#c9c4b8')
    for a, b in ((x0 + 3, x0 + 24), (x1 - 24, x1 - 2)):
        for k, h in enumerate((32, 26, 20, 14)):
            slab([(a, y0 + 25), (b, y0 + 25), (b, y0 + 36 + k * 7), (a, y0 + 36 + k * 7)], h, 'tower_hotel', '#c9c4b8')
    # convention centre: low, muted red hipped roof with pale ribs
    q = NB[122737525]; x0, x1, y0, y1 = min(p[0] for p in q), max(p[0] for p in q), min(p[1] for p in q), max(p[1] for p in q)
    slab(q, 9, P, '#cfc6bb'); m.prism(ccw(q), g, g + 9, P, caps='', color='#d9cfc3')
    c = ((x0 + x1) / 2, (y0 + y1) / 2, g + 19); R = [(x0 + 9, y0 + 9), (x1 - 9, y0 + 9), (x1 - 9, y1 - 9), (x0 + 9, y1 - 9)]
    for a, b in zip(R, R[1:] + R[:1]):
        m.add([(*a, g + 10.4), (*b, g + 10.4), c], [(0, 1, 2)], P, color='#a65f62')
    for a in R:
        m.beam((*a, g + 10.5), c, 2.0, .7, P, color='#d3bfae')
    # curved commercial complex with the patchwork glass front, the 15-floor block, hospital, apartment towers
    slab(NB[91003802], 40, 'tower_glass', '#aeb0ae'); slab(NB[194740174], 57, 'tower_office', '#aeb0ae')
    for k, h in ((635917147, 0), (598030839, 34), (628016227, 66), (628016226, 63), (628016224, 63)):
        if h:
            slab(NB[k], h, 'tower_flats' if h > 40 else 'tower_hotel', '#c4c2ba', z=g if h > 40 else -4)
    r = random.Random(12)                                                                            # low city fabric to close the horizon
    for _ in range(46):
        a = r.uniform(0, 2 * PI); d = r.uniform(165, 232)
        x, y = d * math.cos(a), d * math.sin(a) * .92 + 20
        if abs(y - road_n(x)) < 24 or not (-232 < x < 232 and -168 < y < 222) or any(inside((x, y), [((p[0] - 0), p[1]) for p in q]) for q in NB.values()) or (70 < x < 215 and -60 < y < 200) or (-110 < x < 110 and 60 < y):
            continue
        w, dd, h = r.uniform(12, 24), r.uniform(10, 18), r.uniform(7, 19)
        c_, s_ = math.cos(.2), math.sin(.2)
        poly = [(x + u * c_ - v * s_, y + u * s_ + v * c_) for u, v in ((-w / 2, -dd / 2), (w / 2, -dd / 2), (w / 2, dd / 2), (-w / 2, dd / 2))]
        slab(poly, h, 'tower_flats', '#c4c2ba', z=height(x, y) - .5, para=.6)
    return m


# ---------------------------------------------------------------- trees
def tree_mesh(seed, h, spread):
    """Dense street tree: opaque lumpy crown lobes with a canopy texture, broken up by leaf cards at the silhouette."""
    m = MB(f'tree{seed}'); r = random.Random(seed)
    m.tube([(0, 0, -.3), (r.uniform(-.1, .1), 0, h * .22), (0, 0, h * .45)], .20, P, n=5, color='#5a4a3c', caps=False)
    lobes = []
    for i in range(4):
        a = i * PI / 2 + r.uniform(-.4, .4); d = spread * r.uniform(.40, .56)
        lobes.append(((d * math.cos(a), d * math.sin(a), h * r.uniform(.52, .66)), spread * r.uniform(.56, .66)))
    lobes.append(((0, 0, h * .76), spread * .66))
    c0 = np.array((0, 0, h * .48))
    nu, nv = 7, 4

    def out(p):                                                           # normals bent outwards from the crown: soft shading
        n = np.array(p) - c0; n = n / np.linalg.norm(n) + (0, 0, .35)
        return tuple(n / np.linalg.norm(n))
    V, F = [], []
    for (x, y, z), s in lobes:
        k = len(V); ph = r.uniform(0, 1)
        V.append((x, y, z - s * .62)); V.append((x, y, z + s * .70))
        for j in range(1, nv):
            t = PI * j / nv
            for i in range(nu):
                a = 2 * PI * (i + ph) / nu; q = 1 + r.uniform(-.16, .16)
                V.append((x + s * q * math.sin(t) * math.cos(a), y + s * q * math.sin(t) * math.sin(a), z - s * .66 * math.cos(t) * q))
        g = lambda j, i: k + 2 + (j - 1) * nu + i % nu
        for i in range(nu):
            F.append((k, g(1, i + 1), g(1, i))); F.append((k + 1, g(nv - 1, i), g(nv - 1, i + 1)))
            for j in range(1, nv - 1):
                F.append((g(j, i), g(j, i + 1), g(j + 1, i + 1), g(j + 1, i)))
    uv = lambda p: ((p[0] * .8 + p[1] * .6) / 2.6, (p[2] + p[0] * .3) / 2.6)
    m.add(V, F, 'x_foliage', uvs=[uv(V[i]) for f in F for i in f], normals=[out(V[i]) for f in F for i in f], smooth=True)
    V, F, N, UV = [], [], [], []
    for (x, y, z), s in lobes:
        for i in range(6):
            a, e = i * 1.05 + r.uniform(-.3, .3), r.uniform(-.25, 1.1)
            u = np.array([-math.sin(a), math.cos(a), 0]); d = np.array([math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)])
            v = np.cross(d, u); ro = r.uniform(-.7, .7)
            u, v = u * math.cos(ro) + v * math.sin(ro), v * math.cos(ro) - u * math.sin(ro)
            c = np.array((x, y, z)) + d * s * np.array((.92, .92, .66)) * r.uniform(.86, 1.0); w = s * r.uniform(.62, .85)
            k = len(V); q = [c - u * w - v * w, c + u * w - v * w, c + u * w + v * w, c - u * w + v * w]
            V += [tuple(p) for p in q]; F.append((k, k + 1, k + 2, k + 3)); UV += [(0, 0), (1, 0), (1, 1), (0, 1)]
            N += [out(p) for p in q]
    m.add(V, F, 'x_leaf', uvs=UV, normals=N)
    return m


def palm_mesh():
    m = MB('palmtree'); r = random.Random(2); h = 7.5
    m.tube([(0, 0, -.3), (.1, .05, h * .5), (.08, .1, h)], .20, P, n=6, color='#9a8f7d', caps=False)
    m.cyl(.08, .1, h - 1.3, .17, 1.4, P, n=6, color='#6f8f4a', caps='')
    S = []
    for i in range(15):
        a = i * 2.4; S.append((.08 + .1 * math.cos(a), .1 + .1 * math.sin(a), h, 1.7, 3.1, a - PI / 2, -r.uniform(.35, 1.9)))
    cards(m, 'leaves_palm', 0, 0, h - 1.5, S, up=.6)
    return m


def scatter():
    """Positions follow the aerials: double rows along ITPL Main Road, the east avenue, the junction garden, the woods to the west and north-west."""
    r = random.Random(21); out = []
    def clear(x, y, pad=0):
        if inside((x, y), mall_hole) or not (-236 < x < 236 and -172 < y < 226):
            return False
        for nm, q, _, _ in ST:
            if nm in ('road', 'drive', 'plaza', 'serv', 'hole', 'court', 'fore') and inside((x, y), q):
                return False
        return not any(inside((x, y), q) for q in NB.values()) and math.dist((x, y), DRUM_NE[:2]) > 13 and math.dist((x, y), DRUM_NW[:2]) > 12
    def put(k, x, y, s, force=False):
        if force or clear(x, y):
            out.append((k, x, y, s, r.uniform(0, 2 * PI)))
    for e in np.arange(-225, 226, 9.5):                                                             # road edges and median
        put(r.randrange(3), e + r.uniform(-2, 2), road_n(e) - 13.5 + r.uniform(-1.5, 1.5), r.uniform(.95, 1.35))
        put(r.randrange(3), e + 4 + r.uniform(-2, 2), road_n(e + 4) - 22 + r.uniform(-3, 3), r.uniform(.9, 1.4))
        if not (-15 < e < 14) and not (44 < e < 76) and not (-72 < e < -45):
            put(r.randrange(3), e + r.uniform(-1.5, 1.5), road_n(e) + 13.0 + r.uniform(-1, 1), r.uniform(1.0, 1.4), force=abs(e) < 60)
    for e in (-38, -31, -24.5, -17, 15.5, 21.5, 28, 36, 42):                                         # planting beds in front of the mall
        put(r.randrange(3), e, bnd(e) - 4.2 + r.uniform(-1, 1), r.uniform(1.25, 1.6), True)
    for x, y in EAST[::2]:
        for d in (-7.8, 7.8):
            put(r.randrange(3), x + d + r.uniform(-.8, .8), y + r.uniform(-2, 2), r.uniform(.95, 1.25))
    for n in np.arange(-46, 76, 7.0):
        if not (-9 < n < 9):
            put(r.randrange(3), 66.2 + r.uniform(-.5, .5) if n > 14 or n < -17 else 75.0, n + r.uniform(-1, 1), r.uniform(.8, 1.05), n > 14 or n < -17)
        put(r.randrange(3), 75.8 + r.uniform(-.5, .5), n + 3, r.uniform(.85, 1.1), True)
    for x, y in WEST[::2]:
        for d in (-8.5, 8.5, 16):
            put(r.randrange(3), x + d + r.uniform(-1, 1), y + r.uniform(-2, 2), r.uniform(.9, 1.2))
    for _ in range(26):                                                                             # triangular junction garden (ext08)
        put(r.randrange(3), r.uniform(-128, -94), r.uniform(-46, -14), r.uniform(.8, 1.15))
    for i in range(16):                                                                             # royal palms round the drum and car park
        a = math.radians(188 + i * 8.4); put(3, -77.2 + 16.5 * math.cos(a), -9.9 + 16.5 * math.sin(a), r.uniform(.9, 1.15), True)
    for n in np.arange(6, 50, 6.0):
        put(3, -91.5 + (n - 6) * .19, n, r.uniform(.85, 1.1), True)
    for i in range(11):
        put(3, -42 + i * 6.8, 72.5, r.uniform(.6, .8), True)
    for i in range(130):                                                                            # woods west and north-west, garden south of the road
        put(r.randrange(3), r.uniform(-232, -112), r.uniform(-45, 224), r.uniform(1.0, 1.6))
    for i in range(46):
        put(r.randrange(3), r.uniform(-230, 230), r.uniform(-172, -118), r.uniform(1.0, 1.5))
    for i in range(40):
        put(r.randrange(3), r.uniform(-108, -44), r.uniform(80, 224), r.uniform(1.0, 1.5))
    for i in range(34):
        put(r.choice((0, 1, 2, 3)), r.uniform(92, 138), r.uniform(-60, 100), r.uniform(.8, 1.1))
    return out


def build():
    tot = draws = 0
    for fn in (ground, furniture, neighbours):
        mb = fn(); flatten(mb)
        ob = mb.to_object(mb.name); t = mb.tris(); tot += t; draws += len(ob.data.materials)
        print(f'NODE {mb.name:20s} {t:7d} tris  {[m.name for m in ob.data.materials]}')
    kinds = [tree_mesh(1, 9.6, 3.9), tree_mesh(2, 8.4, 3.5), tree_mesh(3, 10.8, 4.4), palm_mesh()]
    meshes = []
    for i, k in enumerate(kinds):
        o = k.to_object(f'site_tree{i}_src'); meshes.append(o.data); bpy.data.objects.remove(o); draws += len(meshes[-1].materials)
        print(f'TREE {i} {k.tris()} tris')
    pos = scatter()
    for j, (k, x, y, s, rz) in enumerate(pos):
        o = bpy.data.objects.new(f'site_tree{k}_{j}', meshes[k]); bpy.context.scene.collection.objects.link(o)
        o.location, o.scale, o.rotation_euler = (x, y, height(x, y)), (s, s, s * (.92 + (j * 37 % 17) / 100)), (0, 0, rz)
        tot += kinds[k].tris()
    sh = K.shrub(1, .62); hd = sh.to_object('site_shrub_src'); sm_ = hd.data; bpy.data.objects.remove(hd); draws += len(sm_.materials); n = 0
    r = random.Random(4)
    beds = [(24.6 + i * .8, sline(24.6 + i * .8) - 1.45, .45) for i in range(30)]
    beds += [(e, bnd(e) + 1.0, .1) for e in np.arange(-42, -10, 1.5)] + [(e, bnd(e) + 1.0, .1) for e in np.arange(10.6, 44, 1.5)] + [(e, sline(e) - 9.3, 0) for e in np.arange(-38, -19, 1.7)] + [(e, sline(e) - 9.3, 0) for e in np.arange(19, 43, 1.7)]
    beds += [(66.4, y, 0) for y in np.arange(-46, -16, 1.8)] + [(-46 + i * 1.6, 71.2, 0) for i in range(50)]
    for x, y, dz in beds:
        o = bpy.data.objects.new(f'site_shrub_{n}', sm_); bpy.context.scene.collection.objects.link(o); n += 1
        q = r.uniform(.8, 1.1); o.location, o.scale, o.rotation_euler = (x, y, height(x, y) + dz), (q, q, q), (0, 0, r.uniform(0, 6)); tot += sh.tris()
    print(f'{len(pos)} trees, {n} shrubs')
    return tot, draws
