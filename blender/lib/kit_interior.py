"""Interior parts, built to docs/research/visual-spec.md.
Every function returns an MB (or draws into one) in local metres: x across, y forward, z up, floor at 0."""
import math
import random
import numpy as np
from .mb import MB, ccw, tess, rotz, rotx

PI = math.pi


# ------------------------------------------------------------------ helpers
def offset2(P, d):
    """Offset an open (y,z) polyline to its left by d (left of +y travel = up)."""
    P = [np.array(p, float) for p in P]
    out = []
    for i, p in enumerate(P):
        d0 = P[i] - P[i - 1] if i else P[1] - P[0]
        d1 = P[i + 1] - P[i] if i < len(P) - 1 else P[-1] - P[-2]
        d0 = d0 / np.linalg.norm(d0)
        d1 = d1 / np.linalg.norm(d1)
        m = np.array([-d0[1], d0[0]]) + np.array([-d1[1], d1[0]])
        out.append(tuple(p + m * (2 / m.dot(m)) * d))
    return out


def strip_yz(mb, A, B, x, mat, face=1, **k):
    """Vertical sheet at constant x between curves A (upper) and B (lower) of (y,z). face=+1 looks to +x."""
    for i in range(len(A) - 1):
        q = [(x, *B[i]), (x, *B[i + 1]), (x, *A[i + 1]), (x, *A[i])]
        mb.quad(*(q if face > 0 else q[::-1]), mat, **k)


def across(mb, A, x0, x1, mat, up=1, **k):
    for i in range(len(A) - 1):
        q = [(x0, *A[i]), (x1, *A[i]), (x1, *A[i + 1]), (x0, *A[i + 1])]
        mb.quad(*(q if up > 0 else q[::-1]), mat, **k)


def panel_xz(mb, outer, holes, y, mat, color=None):
    """Flat wall in the XZ plane facing -y, with holes."""
    pts, tri = tess([ccw(outer)] + [ccw(h)[::-1] for h in holes])
    mb.add([(p[0], y, p[1]) for p in pts], tri, mat, color=color)


# ---------------------------------------------------------------- escalator
def escalator(rise=4.5, angle=30, l0=2.5, l1=2.5, step_w=1.0, discs=True):
    """Origin: centre of the lower landing edge; climbs towards +y. Length = l0 + rise/tan(angle) + l1 (12.8 m for 4.5 m).
    Plain pale sides, glass balustrade, black handrail, dark steps, purple sign with four white discs at each newel."""
    m = MB('escalator')
    th = math.radians(angle)
    run = rise / math.tan(th)
    L = l0 + run + l1
    r = 1.6
    t = r * math.tan(th / 2)
    lo = [(l0 - t + r * math.sin(th * i / 4), r - r * math.cos(th * i / 4)) for i in range(5)]
    hi = [(L - (l1 - t + r * math.sin(th * i / 4)), rise - (r - r * math.cos(th * i / 4))) for i in range(5)][::-1]
    C = [(0, 0), (l0 - 1.2, 0)] + lo + hi + [(L - l1 + 1.2, rise), (L, rise)]
    zat = lambda y: float(np.interp(y, [p[0] for p in C], [p[1] for p in C]))
    hw = step_w / 2
    W = hw + .33
    top, bot = offset2(C, .10), offset2(C, -1.0)
    for s in (-1, 1):
        strip_yz(m, top, bot, s * W, 'panel_plain', s)
        a, b = sorted((s * W, s * (hw + .06)))
        across(m, top, a, b, 'steel')
        strip_yz(m, top, offset2(C, -.24), s * (hw + .06), 'steel', -s)
    across(m, bot, -W, W, 'panel_plain', -1)
    for y, zt, zb, d in ((0, .0, -1.0, -1), (L, rise, rise - 1.0, 1)):
        q = [(-W, y, zb), (W, y, zb), (W, y, zt), (-W, y, zt)]
        m.quad(*(q if d < 0 else q[::-1]), 'panel_plain')
    e = .55
    ys = [(e, 0)] + C[2:-2] + [(L - e, rise)]
    up, dn, gl = offset2(ys, .93), offset2(ys, .10), offset2(ys, .90)
    R = .415
    for s in (-1, 1):
        x = s * (hw + .12)
        strip_yz(m, gl, dn, x, 'glass_clear')
        for cy, cz, sg in ((e, .515, -1), (L - e, rise + .515, 1)):
            m.poly([(x, cy + sg * (R - .03) * math.cos(a), cz + (R - .03) * math.sin(a)) for a in np.linspace(-PI / 2, PI / 2, 9)], 'glass_clear')
        a0 = [(x, e - R * math.cos(a), .515 + R * math.sin(a)) for a in np.linspace(-PI / 2, PI / 2, 7)]
        a1 = [(x, L - e + R * math.cos(a), rise + .515 + R * math.sin(a)) for a in np.linspace(PI / 2, -PI / 2, 7)]
        m.tube(a0[:-1] + [(x, *p) for p in up] + a1[1:], .042, 'rubber', n=6, ry=.028)
        if discs:                                  # purple newel boards with a red WARNING band and white lines of text
            for cy, cz in ((.60, 0.0), (L - .60, rise)):
                xx = x + s * .03
                m.box(xx, cy, cz + .26, .03, .84, .46, 'paint', color='#4a0f57', bevel=.013)
                f = xx + s * .017
                m.box(f, cy, cz + .57, .006, .72, .09, 'paint', color='#c8242b', skip='BT')
                for q in range(3):
                    m.box(f, cy - .04 * q, cz + .48 - q * .075, .006, .60 - .10 * q, .028, 'paint', color='#f2f0ee', skip='BT')
    y0_, n = 1.15, int((L - 2.3) / .4)
    p = (L - 2.3) / n
    prev = 0.0
    for i in range(n):
        y0 = y0_ + i * p
        z = zat(y0 + p * .5)
        z = 0.0 if z < .02 else rise if z > rise - .02 else z
        if z - prev > .004:
            m.quad((-hw, y0, prev), (hw, y0, prev), (hw, y0, z), (-hw, y0, z), 'step_metal')
        m.quad((-hw, y0, z), (hw, y0, z), (hw, y0 + .035, z), (-hw, y0 + .035, z), 'paint', color='#c9a51f')
        m.quad((-hw, y0 + .035, z), (hw, y0 + .035, z), (hw, y0 + p, z), (-hw, y0 + p, z), 'step_metal')
        prev = z
    for a, b, z in ((0, y0_, .012), (L - y0_, L, rise + .012)):
        m.box(0, (a + b) / 2, z - .1, step_w + .12, b - a, .1, 'step_metal', skip='BEW')
    return m


def escalator_length(rise=4.5, angle=30, l0=2.5, l1=2.5):
    return l0 + l1 + rise / math.tan(math.radians(angle))


# --------------------------------------------------------------- void edges
def rail_run(m, path, closed, base, rail=1.15, post=1.35, off=.12, glass='glass_clear'):
    """Glass between twin flat stainless posts, round metal top rail. off = distance to the right of the path."""
    o = off
    m.sweep([(o, base + .06), (o, rail - .11)], path, glass, closed=closed)
    rnd = [(o + .027 * math.cos(a), rail + .027 * math.sin(a)) for a in np.linspace(0, 2 * PI, 7)]
    m.sweep(rnd, path, 'steel', closed=closed, smooth=True)
    n = len(path)
    for i in range(n if closed else n - 1):
        a, b = np.array(path[i][:2], float), np.array(path[(i + 1) % n][:2], float)
        l = np.linalg.norm(b - a)
        if l < .3:
            continue
        d = (b - a) / l
        nr = np.array([d[1], -d[0]])
        k = max(1, round(l / post))
        ang = math.atan2(d[1], d[0])
        z0 = path[i][2] if len(path[i]) > 2 else 0
        for j in range(k):
            for s in (-.032, .032):
                q = a + d * (l * (j + .5) / k) + nr * (o + s)
                m.box(q[0], q[1], base + z0, .05, .010, rail - base - .02, 'steel', rz=ang, skip='TB')


def void_edge(m, path, closed=True, drop=1.54, up=.12, t=.24, face='panel_pale', glass=True, kerb='stone_dark', segm=None, gaps=()):
    """Gallery front: tall concrete-look (or timber) fascia, low dark kerb, glass balustrade.
    Path = slab edge with the void on its LEFT (a CCW void polygon), z = finished floor."""
    m.sweep([(0, up), (0, -drop), (t, -drop)], path, face, closed=closed, caps=False, segm=segm)
    m.sweep([(t, 0), (t, up), (0, up)], path, kerb, closed=closed, caps=False)
    if glass:
        for run, cl in split_gaps(path, closed, gaps):
            rail_run(m, run, cl, up, off=t * .5)
    return m


def split_gaps(path, closed, gaps):
    """Cut openings out of a polyline. gaps: (x, y, half width) discs on the path. Yields (points, closed)."""
    if not gaps:
        return [(path, closed)]
    P = [np.array(p[:2], float) for p in path]
    n = len(P)
    runs, cur = [], []
    for i in range(n if closed else n - 1):
        a, b = P[i], P[(i + 1) % n]
        l = np.linalg.norm(b - a)
        d = (b - a) / max(l, 1e-9)
        cuts = []
        for x, y, h in gaps:
            v = np.array([x, y]) - a
            s, o = v.dot(d), abs(v[0] * d[1] - v[1] * d[0])
            if o < .6 and s + h > 0 and s - h < l:
                cuts.append((max(0, s - h), min(l, s + h)))
        s0 = 0.0
        for c0, c1 in sorted(cuts):
            if c0 - s0 > .25:
                cur += [tuple(a + d * s0)] if not cur else []
                cur.append(tuple(a + d * c0))
            if len(cur) > 1:
                runs.append(cur)
            cur, s0 = [], max(s0, c1)
        if l - s0 > .25:
            if not cur:
                cur = [tuple(a + d * s0)]
            cur.append(tuple(b))
        else:
            if len(cur) > 1:
                runs.append(cur)
            cur = []
    if len(cur) > 1:
        if closed and runs and np.allclose(runs[0][0], cur[-1], atol=1e-6):
            runs[0] = cur[:-1] + runs[0]
        else:
            runs.append(cur)
    return [(r, False) for r in runs]


def balustrade_segment(length=4.0, timber=False):
    m = MB('balustrade')
    return void_edge(m, [(length / 2, 0), (-length / 2, 0)], closed=False, face='timber_dark' if timber else 'panel_pale')


def air_nozzle(m, x, y, z, rz=0.0):
    """Round black jet nozzle fixed under the lowest slab edges."""
    k = MB()
    R = rotx(PI / 2)
    k.lathe([(.10, .02), (.17, .10), (.20, .10), (.20, -.06)][::-1], 'metal_dark', n=12, R=R)
    k.lathe([(.0, .02), (.10, .02)], 'metal_grey', n=10, R=R)
    m.stamp(k, x, y, z, rz)


def column(m, x, y, h, w=.9, black='EW', z=0.0):
    """Square column; faces named in `black` (N,S,E,W) are gloss black panels, the rest concrete-look."""
    for f in 'NSEW':
        m.box(x, y, z, w, w, h, 'gloss_black' if f in black else 'panel_pale', skip='TB' + ''.join(c for c in 'NSEW' if c != f))
    return m


# --------------------------------------------------------------- shopfronts
def mannequin(m, x, y, z, color, rz=0.0, skin='#e9e5de'):
    k = MB()

    def loft(rs, col):
        n = 6
        V = [(rx * math.cos(a), ry * math.sin(a), zz) for zz, rx, ry in rs for a in np.linspace(0, 2 * PI, n + 1)[:-1]]
        F = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(rs) - 1) for j in range(n)]
        k.add(V, F, 'paint', color=col, smooth=True)
    loft([(.05, .05, .05), (.80, .13, .10)], '#3a3a40')
    loft([(.55, .24, .18), (.95, .15, .11), (1.22, .19, .12), (1.42, .19, .09), (1.47, .05, .05)], color)
    loft([(1.45, .045, .045), (1.55, .05, .05)], skin)
    k.ellipsoid(0, 0, 1.64, .075, .09, .115, 'paint', n=6, m=4, color=skin)
    k.cyl(0, 0, 0, .17, .02, 'paint', n=8, color='#b9bcc0', caps='T')
    m.stamp(k, x, y, z, rz)


CLOTH = ('#a8352c', '#e4c9a3', '#27466b', '#d8d4cc', '#7a5a86', '#c98a2b', '#b9413a', '#5e7a5a')
FRONT = {   # frame, bulkhead, accent
    'portal': ('#141517', '#141517', '#e8e6e0'),
    'open': ('#ecebe7', '#f4f3ef', '#c9ccd0'),
    'timber': ('#2a2725', '#7d5133', '#c79f6d'),
    'glass': ('#b8bcc0', '#26282c', '#ffffff'),
    'frames': ('#101113', '#131415', '#ffffff'),
    'heritage': ('#1f3d38', '#1f3d38', '#c79a4b'),
    'shutter': ('#8b8f93', '#d5d6d6', '#5a0a5c'),
}


def shopfront(w=6.0, h=3.6, variant='portal', seed=0, paint=None, extra=None, tint=None, display='cloth'):
    """Frontage x in 0..w at y=0, passage towards -y. Solid parts all use material 'paint' (one draw call per unit);
    glass and lights go to `extra` (merged per level). Returns (solid, extra, sign), sign = dict(x,y,z,w,h) for the app."""
    from . import displays as D
    m = paint or MB('front')
    g = extra or MB('front_glass')
    rnd = random.Random(seed)
    fr, bh, ac = FRONT[variant]
    if tint:
        fr = bh = tint
    p = min(.45, w * .08)
    op = min(3.1, h - .46)
    sign = dict(x=w / 2, y=-.20, z=(op + h) / 2, w=min(w * .62, 5.0), h=max(.32, (h - op) * .7))

    def B(x0, x1, z0, z1, y0, y1, c, sk=''):
        m.box((x0 + x1) / 2, (y0 + y1) / 2, z0, x1 - x0, y1 - y0, z1 - z0, 'paint', color=c, skip=sk)

    def G(x0, x1, z0, z1, y=0.0):
        g.quad((x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1), 'glass_shop')
    if variant == 'shutter':
        B(0, w, op, h, -.10, .1, bh, 'N')
        for s0, s1 in ((0, p), (w - p, w)):
            B(s0, s1, 0, op, -.10, .1, fr, 'BN')
        n = 14
        for i in range(n):
            z0 = op * i / n
            m.quad((p, .03, z0), (w - p, .03, z0), (w - p, -.01, z0 + op / n), (p, -.01, z0 + op / n), 'paint', color='#9a9ea2')
        B(p, w - p, 1.05, 1.95, -.05, -.02, ac, 'N')
        return m, g, sign
    door = min(max(1.8, w * .3), 3.4) if w > 3.2 else w * .5
    dx = w / 2 if w < 7 else w * rnd.choice((.35, .5, .65))
    d0, d1 = dx - door / 2, dx + door / 2
    proj = {'portal': .16, 'open': .06, 'timber': .10, 'glass': .02, 'heritage': .12, 'frames': .04}[variant]
    B(0, w, op, h, -proj, .22, bh, 'N')
    for s0, s1 in ((0, p), (w - p, w)):
        B(s0, s1, 0, op, -proj, .22, fr, 'BNT')
    if variant == 'portal':
        g.quad((p, -.04, op - .012), (p, -.10, op - .012), (w - p, -.10, op - .012), (w - p, -.04, op - .012), 'light_warm')
        for a, b in ((p, d0), (d1, w - p)):
            if b - a < .5:
                continue
            B(a, b, 0, .16, -.05, .75, '#1d1e21', 'BN')
            G(a, b, .16, op)
            e = b if a == p else a
            B(e - .02, e + .02, .16, op, -.02, .02, '#2a2b2e', 'BT')
            k = min(5, max(1, int((b - a) / 1.0)))
            for i in range(k):
                D.item(m, display, a + (i + .5) * (b - a) / k, .42, .16, rnd)
    elif variant == 'open':
        g.box(w / 2, .02, op - .04, w - 2 * p, .04, .04, 'light_warm', skip='TN')
        if w > 4:
            for x in (p + .6, w - p - .6):
                if display == 'cloth':
                    B(x - .4, x + .4, 0, .35, .15, .95, '#dcdad4', 'B')
                D.item(m, display, x, .55, .35 if display == 'cloth' else 0, rnd)
    elif variant == 'timber':
        n = min(60, max(4, int(w / .2)))
        for i in range(n):
            m.box((i + .5) * w / n, -proj - .03, op + .04, .08, .06, h - op - .08, 'paint', color=ac if i % 5 == 0 else bh, skip='NTB')
        for a, b in ((p, d0), (d1, w - p)):
            if b - a < .4:
                continue
            B(a, b, 0, .45, -.04, .04, bh, 'BN')
            G(a, b, .45, op)
            k = max(1, round((b - a) / 1.0))
            for i in range(k + 1):
                x = a + (b - a) * i / k
                B(x - .02, x + .02, .45, op, -.03, .03, fr, 'BTN')
            B(a, b, 2.18, 2.22, -.03, .03, fr, 'EWN')
            for i in range(min(3, max(1, int((b - a) / 1.3)))):
                D.item(m, display, a + (i + .5) * (b - a) / min(3, max(1, int((b - a) / 1.3))), .60, .02, rnd)
    elif variant == 'frames':
        G(p, w - p, .03, op)
        k = max(3, round((w - 2 * p) / 1.25))
        for i in range(k + 1):
            x = p + (w - 2 * p) * i / k
            B(x - .035, x + .035, 0, op, -.05, .05, fr, 'BTN')
        for z in (.9, 2.1):
            B(p, w - p, z, z + .03, -.03, .03, fr, 'EWN')
        for i in range(1, k, 3):                      # lit outline round every third bay
            x0, x1 = p + (w - 2 * p) * i / k, p + (w - 2 * p) * (i + 1) / k
            for x in (x0, x1):
                g.box(x, -.07, .02, .05, .03, op - .04, 'light_cool', skip='BTN')
            g.box((x0 + x1) / 2, -.07, op - .06, x1 - x0, .03, .05, 'light_cool', skip='N')
    elif variant == 'glass':
        G(p, d0, .04, op)
        G(d1, w - p, .04, op)
        B(p, w - p, 0, .04, -.03, .03, '#8d9196', 'B')
        for a, b, hx in ((d0, dx, dx - .08), (dx, d1, dx + .08)):
            g.quad((a + .02, .02, .03), (b - .02, .02, .03), (b - .02, .02, op - .02), (a + .02, .02, op - .02), 'glass_shop')
            m.box(hx, -.02, .85, .03, .03, .9, 'paint', color='#d6d8da')
        for z in (op + .03, h - .08):
            g.box(w / 2, -.03, z, w - .1, .03, .035, 'light_cool', skip='N')
        for x in (d0, d1):
            B(x - .02, x + .02, 0, op, -.02, .02, '#8d9196', 'BT')
        for a, b in ((p, d0), (d1, w - p)):
            for i in range(min(3, int((b - a) / 1.0))):
                D.item(m, display, a + (i + .5) * (b - a) / min(3, int((b - a) / 1.0)), .62, .02, rnd)
    elif variant == 'heritage':
        B(-.02, w + .02, h - .14, h - .04, -proj - .10, -proj, fr, 'N')
        for z in (op + .02, h - .19):
            B(0, w, z, z + .03, -proj - .028, -proj, ac, 'N')
        for s0 in (0, w - p):
            B(s0 + .05, s0 + p - .05, .25, 2.6, -proj - .02, -proj, ac, 'N')
            B(s0 + .07, s0 + p - .07, .27, 2.58, -proj - .03, -proj - .02, fr, 'N')
        for a, b in ((p, d0), (d1, w - p)):
            if b - a < .4:
                continue
            B(a, b, 0, .7, -.05, .6, fr, 'BN')
            B(a + .08, b - .08, .14, .56, -.065, -.05, ac, 'N')
            B(a + .1, b - .1, .16, .54, -.075, -.065, fr, 'N')
            G(a, b, .7, op)
            k = min(6, max(1, int((b - a) / .6)))
            k = max(1, k // 2) if display != 'cloth' else 0
            for i in range(k):
                D.item(m, display, a + (i + .5) * (b - a) / k, .28, .7, rnd, base=False)
            if display == 'cloth':
                for i in range(max(1, int((b - a) / 1.1))):
                    D.item(m, display, a + (i + .5) * (b - a) / max(1, int((b - a) / 1.1)), .95, .02, rnd)
        g.quad((p, .05, op - .012), (p, .0, op - .012), (w - p, .0, op - .012), (w - p, .05, op - .012), 'light_warm')
    return m, g, sign


# ---------------------------------------------------------- shop fit-out (all 'paint')
TONES = ('#b23a35', '#e2c08d', '#2f4d70', '#d9d5cc', '#6f5a80', '#c78a2f', '#4f7059', '#8a8d92', '#e8e4da', '#3a3b41', '#d17f86')


def shelf_wall(w=2.4, h=2.3, d=.4, rnd=None, wood='#cbb394'):
    m = MB('shelf')
    r = rnd or random.Random(1)
    m.box(0, -.02, 0, w, .04, h, 'paint', color='#efece5', skip='BN')
    for z in np.arange(.15, h - .2, .5):
        m.box(0, -d / 2, z, w, d, .03, 'paint', color=wood, skip='NEW')
        x = -w / 2 + .06
        while x < w / 2 - .2:
            bw = r.uniform(.2, .46)
            if r.random() < .85:
                m.box(x + bw / 2, -d * .5, z + .03, bw * .92, d * .7, r.uniform(.14, .34), 'paint', color=r.choice(TONES), skip='BN')
            x += bw + .02
    return m


def rack(w=1.3, rnd=None):
    m = MB('rack')
    r = rnd or random.Random(2)
    k = '#2a2b2e'
    for s in (-1, 1):
        m.box(s * w / 2, 0, 0, .03, .45, .03, 'paint', color=k, skip='B')
        m.box(s * w / 2, 0, 0, .03, .03, 1.45, 'paint', color=k, skip='B')
    m.box(0, 0, 1.42, w, .03, .03, 'paint', color=k)
    c, c2 = r.choice(TONES), r.choice(TONES)
    for i in range(8):
        x = -w / 2 + .1 + (w - .2) * i / 7
        L = r.uniform(.75, 1.0)
        m.box(x, 0, 1.40 - L, .06, .42, L, 'paint', color=c if i < 5 else c2, skip='T')
    return m


def counter(w=2.2):
    m = MB('counter')
    m.box(0, 0, 0, w, .6, 1.0, 'paint', color='#7d5a3e', skip='B')
    m.box(0, 0, 1.0, w + .06, .68, .05, 'paint', color='#efece5')
    m.box(-w * .25, 0, 1.05, .34, .05, .28, 'paint', color='#1b1c1f')
    return m


def table_display(rnd=None):
    m = MB('display')
    r = rnd or random.Random(3)
    m.box(0, 0, .72, 1.6, .8, .05, 'paint', color='#cbb394')
    for sx in (-1, 1):
        m.box(sx * .7, 0, 0, .05, .7, .72, 'paint', color='#2a2b2e', skip='BT')
    for i in range(4):
        for j in range(2):
            m.box(-.57 + i * .38, -.18 + j * .36, .77, .3, .28, r.uniform(.05, .16), 'paint', color=r.choice(TONES), skip='B')
    return m


# ------------------------------------------------------------- lift
def lift_shaft(h=22.6, w=2.3, d=2.1, floors=(0, 4.5, 9.0, 13.5, 18.0)):
    """Glazed lift shaft, doors on -y at every floor. Origin: shaft centre at the lowest floor."""
    m = MB('lift_shaft')
    hw, hd = w / 2, d / 2
    for sx in (-1, 1):
        for sy in (-1, 1):
            m.box(sx * hw, sy * hd, 0, .14, .14, h, 'metal_grey', skip='B')
        x = sx * hw
        m.quad((x, -hd, 0), (x, hd, 0), (x, hd, h), (x, -hd, h), 'glass_clear')
        m.box(sx * (hw - .12), .2, 0, .05, .07, h, 'metal_dark', skip='BT')
    m.quad((hw, hd, 0), (-hw, hd, 0), (-hw, hd, h), (hw, hd, h), 'glass_clear')
    for z in sorted({0.0, h - .14, *floors, *(f + 2.6 for f in floors)}):
        if z > h - .13:
            continue
        for sy in (-1, 1):
            m.box(0, sy * hd, z, w - .14, .1, .12, 'metal_grey', skip='EW')
        for sx in (-1, 1):
            m.box(sx * hw, 0, z, .1, d - .14, .12, 'metal_grey', skip='NS')
    for i, f in enumerate(floors):
        nx = floors[i + 1] if i + 1 < len(floors) else h
        m.box(0, -hd, f + 2.25, w - .14, .08, .35, 'steel', skip='EW')
        for sx in (-1, 1):
            m.box(sx * (hw - .25), -hd, f + .12, .36, .08, 2.13, 'steel', skip='BT')
            m.box(sx * .27, -hd + .02, f + .12, .53, .03, 2.13, 'steel', skip='BT')
        m.box(0, -hd - .045, f + 2.36, .34, .01, .12, 'light_warm', skip='N')
        m.box(hw - .25, -hd - .05, f + 1.05, .09, .015, .22, 'metal_dark', skip='N')
        m.quad((-hw, -hd, f + 2.72), (hw, -hd, f + 2.72), (hw, -hd, nx), (-hw, -hd, nx), 'glass_clear')
    return m


def lift_cab(w=1.75, d=1.55, h=2.4):
    m = MB('lift_cab')
    m.box(0, 0, 0, w, d, .12, 'metal_dark')
    m.box(0, 0, h - .16, w, d, .16, 'metal_dark')
    m.box(0, 0, h - .175, w * .7, d * .7, .012, 'light_warm', skip='T')
    for sx in (-1, 1):
        for sy in (-1, 1):
            m.box(sx * (w / 2 - .03), sy * (d / 2 - .03), .12, .06, .06, h - .28, 'steel', skip='BT')
        x = sx * w / 2
        m.quad((x, -d / 2, .12), (x, d / 2, .12), (x, d / 2, h - .16), (x, -d / 2, h - .16), 'glass_clear')
        m.box(sx * .27, -d / 2, .12, .53, .03, h - .28, 'steel')
    m.quad((w / 2, d / 2, .12), (-w / 2, d / 2, .12), (-w / 2, d / 2, h - .16), (w / 2, d / 2, h - .16), 'glass_clear')
    m.box(0, d / 2 - .08, 1.0, w - .2, .04, .04, 'steel')
    return m


# ------------------------------------------------------------- amphitheatre
LIME = '#b5d13c'


def seat_cube(m, x, y, z, w=1.15, d=1.0, h=.45, rz=0.0):
    m.box(x, y, z, w, d, h, 'paint', color=LIME, bevel=.025, rz=rz)


def amphitheatre(w=16.0, rise=5.4, n=12, run=1.2, seed=3, cubes=True, aisle=1.7):
    """In-Cube steps: 12 tiers of 0.45 x 1.2 m. Origin: middle of the lowest riser at LG; climbs towards +y.
    Dark granite with broken pale strips, half-steps in both side aisles, four trails of lime cube seats."""
    m = MB('amphitheatre')
    r = random.Random(seed)
    h = rise / n
    S = .50
    for i in range(n):
        y0, z = i * run, (i + 1) * h
        m.quad((-w / 2, y0, z - h), (w / 2, y0, z - h), (w / 2, y0, z), (-w / 2, y0, z), 'steps_stone')
        xs = [-w / 2, -w / 2 + aisle + r.choice((0, .6, 1.8, 3.0))]
        while xs[-1] < w / 2 - aisle - 1.2:
            xs.append(min(w / 2 - aisle, xs[-1] + r.choice((2.4, 3.6, 4.8, 6.0, 7.2))))
        xs.append(w / 2)
        pale = r.random() < .5
        for k, (a, b) in enumerate(zip(xs[:-1], xs[1:])):
            mt = 'granite_pale' if pale and 0 < k < len(xs) - 2 else 'steps_stone'
            pale = not pale
            m.quad((a, y0, z), (b, y0, z), (b, y0 + S, z), (a, y0 + S, z), mt)
        m.quad((-w / 2, y0 + S, z), (w / 2, y0 + S, z), (w / 2, y0 + run, z), (-w / 2, y0 + run, z), 'steps_stone')
        for k in range(5):
            m.box(-5.4 + k * 2.6 + (i % 2) * 1.1, y0 - .006, z - .16, .07, .012, .05, 'light_cool', skip='N')
        for s in (-1, 1):
            m.box(s * (w / 2 - aisle / 2), y0 - run * .25, z - h, aisle, run * .5, h / 2, 'steps_stone', skip='BN')
    if cubes:
        # int01 back-projected: four trails at e = +/-1.85 and +/-3.6, one cube per tier, inner and outer alternating (they only
        # seem to diverge through perspective). Size 0.55 x 0.51 m from the solved int32 camera.
        for t, i in enumerate(range(n - 1, 3, -1)):
            for s in (-1, 1):
                x = s * ((1.98, 1.86, 1.86, 1.78)[t // 2] if t % 2 == 0 else (3.68, 3.60, 3.62, 3.44)[t // 2])
                y, z = i * run + .06 + .31, (i + 1) * h
                m.box(x, y, z, .55, .62, .51, 'paint', color=LIME, bevel=.02)
                m.box(x + s * .277, y, z + .08, .012, .42, .35, 'paint', color='#6d8416', skip='W' if s > 0 else 'E')
    return m


def raking_wall(m, x, y0, z0, y1, z1, h=1.0, t=.25, face=1, drop=.8, mat='stone_dark', rail=True):
    """Side wall that follows the steps: dark panels, small lights, steel rail. face=+1: public side is +x."""
    for s in (-1, 1):
        xx = x + s * t / 2
        q = [(xx, y0, z0 - drop), (xx, y1, z1 - drop), (xx, y1, z1 + h), (xx, y0, z0 + h)]
        m.quad(*(q if (s > 0) == (y1 > y0) else q[::-1]), mat)
    q = [(x - t / 2, y0, z0 + h), (x + t / 2, y0, z0 + h), (x + t / 2, y1, z1 + h), (x - t / 2, y1, z1 + h)]
    m.quad(*(q if y1 > y0 else q[::-1]), mat)
    n = max(1, int(abs(y1 - y0) / 1.4))
    for i in range(n):
        f = (i + .5) / n
        y, z = y0 + (y1 - y0) * f, z0 + (z1 - z0) * f
        m.box(x + face * (t / 2 + .012), y, z + .42, .02, .10, .10, 'light_cool')
    if rail:
        o = x + face * (t / 2 + .09)
        m.tube([(o, y0, z0 + .92), (o, y1, z1 + .92)], .022, 'steel', n=6)


# ------------------------------------------------------------ Fox in the Field wall
def _seg(c, h):
    R = (c * c / 4 + h * h) / (2 * h)
    return R, h - R


def arch_window(m, cx, z0, c, h, y=0, dx=.75, dz=.85, n=32, frame=.14, bar=.035, straight=0.0, glass='glass_arch'):
    """Gridded window facing -y: circular segment of chord c and rise h on `straight` metres of jamb. Returns outline."""
    R, zc = _seg(c, h)
    zc += z0 + straight
    a = math.asin(min(1, c / 2 / R)) if h <= R else PI - math.asin(c / 2 / R)
    arc = [(cx + R * math.sin(t), zc + R * math.cos(t)) for t in np.linspace(-a, a, n + 1)]
    out = ([(cx - c / 2, z0)] if straight else []) + arc + ([(cx + c / 2, z0)] if straight else [])
    m.poly([(p[0], y + .06, p[1]) for p in out], glass)
    for i in range(len(out) - 1):
        m.beam((out[i][0], y, out[i][1]), (out[i + 1][0], y, out[i + 1][1]), .16, frame, 'metal_dark')
    m.beam((cx - c / 2 - frame / 2, y, z0), (cx + c / 2 + frame / 2, y, z0), .16, frame, 'metal_dark')
    k = max(1, round(c / dx))
    for i in range(1, k):
        x = cx - c / 2 + c * i / k
        t = zc + math.sqrt(max(0, R * R - (x - cx) ** 2))
        m.box(x, y, z0, bar, .07, t - z0, 'metal_dark', skip='BT')
    z, ztop = z0 + dz, zc + R
    while z < ztop - .1:
        hw = c / 2 if z < z0 + straight else math.sqrt(max(0, R * R - (z - zc) ** 2))
        m.box(cx, y, z - bar / 2, 2 * hw, .06, bar, 'metal_dark', skip='EW')
        z += dz
    return out


def moon_disc(m, x, y, z, r=.85):
    """Glowing round disc with a dark seated fox, hung in the big arch; faces -y."""
    R = rotx(PI / 2)
    m.lathe([(r * 1.05, -.06), (r * 1.05, .05), (r * .97, .09), (r * .93, .06)], 'metal_dark', n=28, x=x, y=y, z=z, R=R)
    m.poly([(x + r * .95 * math.cos(a), y - .06, z + r * .95 * math.sin(a)) for a in np.linspace(0, 2 * PI, 29)[:-1]], 'disc_moon')
    fox = [(-.34, -.80), (.42, -.70), (.62, -.42), (.50, -.28), (.40, -.46), (.30, -.40), (.26, -.08), (.12, .10), (.16, .36), (.05, .24),
           (-.05, .38), (-.08, .16), (-.28, .02), (-.12, -.06), (-.14, -.40)]
    pts, tri = tess([ccw(fox)])
    m.add([(x + p[0] * r, y - .075, z + p[1] * r) for p in pts], tri, 'metal_dark')


def fox_figure(m, x, y, z, s=1.0):
    k = MB()
    w = '#f4f1ea'
    k.lathe([(.24, 0), (.27, .12), (.21, .45), (.12, .72), (.08, .80)], 'paint', n=8, color=w)
    k.lathe([(.10, .30), (.13, .38), (.10, .50), (.02, .58)], 'paint', n=6, y=-.12, color='#7fb9b2')
    k.ellipsoid(0, -.02, .90, .15, .16, .14, 'paint', n=8, m=5, color=w)
    k.cyl(0, -.12, .87, .075, .16, 'paint', n=6, r2=.01, R=rotx(PI / 2), color='#f2ede4')
    for sx in (-1, 1):
        k.cyl(sx * .09, 0, 1.0, .055, .17, 'paint', n=4, r2=.0, color='#c9521f')
    k.tube([(.2, .1, .1), (.38, .1, .16), (.42, .08, .36), (.36, .06, .5)], .07, 'paint', n=6, color='#e2783f')
    m.stamp(k, x, y, z, scale=s * .85)


def fox_wall_tf(m, w=16.0, h=4.5, y=0.0, sign=True, fascia=True):
    """TF storey of the north wall: charcoal, six small arched windows, sign on the band. z=0 = TF floor. Faces -y."""
    pit, ww, hh, zb = w / 6.1, 1.5, 2.55, .12
    holes = [arch_window(m, (i - 2.5) * pit, zb, ww, ww / 2, y, dx=.30, dz=.40, n=10, frame=.07, bar=.022, straight=hh - ww / 2) for i in range(6)]
    panel_xz(m, [(-w / 2, 0), (w / 2, 0), (w / 2, h - 1.5), (-w / 2, h - 1.5)], holes, y - .03, 'wall_fox')
    if fascia:
        m.box(0, y - .2, -1.55, w, .5, 1.67, 'panel_pale', skip='EW')
    if sign:
        m.text('FOX IN THE FIELD', 1.12, 'sign_white', depth=.12, bold=.035, x=-.55, y=y - .38, z=.14)
        m.text('crafty brews | clever food', .40, 'paint', depth=.05, bold=.004, x=-.2, y=y - .46, z=-.34, color='#77736c', res=2)
        fox_figure(m, 4.62, y - .36, .12, 1.12)


def fox_wall_4f(m, w=16.0, h=6.6, y=0.0):
    """4F storey: wide half-round gridded window with the disc. z=0 = 4F floor."""
    z0, c, rise = .30, 13.4, 4.1
    out = arch_window(m, 0, z0, c, rise, y, dx=.70, dz=.82, n=36)
    panel_xz(m, [(-w / 2, 0), (w / 2, 0), (w / 2, h - 1.3), (-w / 2, h - 1.3)], [out], y - .03, 'wall_fox')
    m.box(0, y - .2, -1.5, w, .5, 1.67, 'panel_pale', skip='EW')
    moon_disc(m, -4.35, y - .12, z0 + 1.15)


def fox_wall(w=16.0):
    m = MB('fox_wall')
    fox_wall_tf(m, w)
    t = MB()
    fox_wall_4f(t, w)
    m.stamp(t, 0, 0, 4.5)
    m.box(0, -.2, 4.5 + 5.3, w, .5, 1.3, 'panel_pale')
    return m


def led_screen(w=5.4, h=2.9, hang=1.0):
    """Front faces -y, origin at the bottom centre."""
    m = MB('led_screen')
    m.box(0, .10, 0, w, .18, h, 'metal_dark')
    b = .07
    m.add([(-w / 2 + b, .005, b), (w / 2 - b, .005, b), (w / 2 - b, .005, h - b), (-w / 2 + b, .005, h - b)], [(0, 1, 2, 3)],
          'screen_led', uvs=[(0, 0), (1, 0), (1, 1), (0, 1)])
    if hang:
        for s in (-1, 1):
            m.box(s * w * .33, .1, h, .05, .05, hang, 'metal_dark', skip='B')
    return m


# ------------------------------------------------------------- skylight
def skylight(length=49.0, width=16.0, rise=.75, bay=2.18, pane=.85, wall=1.1):
    """Long translucent roof on slim dark lattice trusses running across (x). Very shallow pitch, dark line in the middle,
    upright glazed strip at both ends. Origin: centre of the opening, top of the edge beam."""
    m = MB('skylight')
    hw, hl = width / 2, length / 2
    f = lambda x: wall + rise * (1 - abs(x) / hw)
    n = 14
    xs = np.linspace(-hw, hw, n + 1)
    k = max(1, round(length / bay))
    st = 'truss_dark'
    d = .62
    for i in range(k + 1):
        y = -hl + length * i / k
        for a, b in ((-hw, 0), (0, hw)):
            for o, w_, h_ in ((-.05, .20, .09), (-d, .07, .06)):
                m.beam((a, y, f(a) + o), (b, y, f(b) + o), w_, h_, st, skip_ends=True)
        for j in range(n):
            a, b = xs[j], xs[j + 1]
            c = (a + b) / 2
            m.beam((a, y, f(a) - d), (c, y, f(c) - .05), .035, .035, st, skip_ends=True)
            m.beam((c, y, f(c) - .05), (b, y, f(b) - d), .035, .035, st, skip_ends=True)
    m.box(0, 0, f(0) - .05, .42, length, .07, 'ceiling_dark', skip='NS')
    q = max(1, round(width / pane))
    for j in range(1, q):
        x = -hw + width * j / q
        if abs(x) > .2:
            m.box(x, 0, f(x) - .01, .035, length, .045, st, skip='NS')
    for s in (-1, 1):
        r = [(0, -hl, f(0)), (s * hw, -hl, f(hw)), (s * hw, hl, f(hw)), (0, hl, f(0))]
        m.quad(*(r if s > 0 else r[::-1]), 'glass_sky')
        # outside: ribbed beige upstand walls
        m.box(s * (hw + .5), 0, 0, 1.0, length + 2.0, wall + .02, 'panel_pale', skip='B')
        m.poly([(-hw, s * hl, 0), (hw, s * hl, 0), (hw, s * hl, f(hw)), (0, s * hl, f(0)), (-hw, s * hl, f(hw))], 'glass_sky')
        for j in range(0, 9):
            x = -hw + width * j / 8
            m.box(x, s * hl, 0, .05, .06, f(x), st, skip='BT')
    return m


def edge_spots(m, path, z, pitch=1.6, closed=True):
    """String of small warm spotlights along the skylight edge beam."""
    n = len(path)
    for i in range(n if closed else n - 1):
        a, b = np.array(path[i][:2], float), np.array(path[(i + 1) % n][:2], float)
        l = np.linalg.norm(b - a)
        k = max(1, int(l / pitch))
        for j in range(k):
            p = a + (b - a) * (j + .5) / k
            m.box(p[0], p[1], z, .16, .16, .14, 'metal_dark', skip='')
            m.box(p[0], p[1], z - .012, .10, .10, .01, 'light_warm', skip='T')


# ------------------------------------------------------------- walls of the south void
def living_wall(w=14.0, h=8.0, seed=5):
    """Green wall after int07 and int61: a bright moss field, darker and silver shrub patches standing up to 0.4 m proud of it,
    grass tufts between. Faces -y, origin bottom centre."""
    m = MB('living_wall')
    r = random.Random(seed)
    m.box(0, .12, 0, w, .24, h, 'living_wall', skip='N')
    kinds = ('moss', 'dark', 'olive', 'silver', 'dark', 'moss', 'olive', 'hedge')
    seeds = [(r.uniform(-w / 2, w / 2), r.uniform(0, h), kinds[i % 8]) for i in range(26)]
    mat = dict(moss='leaves_olive', dark='leaves_dark', olive='leaves_hedge', silver='leaves_silver', hedge='leaves_hedge')
    dep = dict(moss=.05, dark=.34, olive=.14, silver=.26, hedge=.20)
    spots = {}
    for i in range(int(w * h * 7.5)):
        x, z = r.uniform(-w / 2 + .3, w / 2 - .3), r.uniform(.05, h - .5)
        q = sorted(seeds, key=lambda s: (s[0] - x) ** 2 * .8 + ((s[1] - z) * 1.1) ** 2)
        k = q[0][2]
        d0 = math.dist((x, z), q[0][:2])
        d1 = math.dist((x, z), q[1][:2])
        dome = min(1.0, max(.15, (d1 - d0) / 1.1))                 # patches swell towards their middle
        if k == 'moss' and r.random() < .55:
            continue
        s = r.uniform(.42, .75) * (.8 if k == 'moss' else 1)
        spots.setdefault(mat[k], []).append((x, .02 - dep[k] * dome * r.uniform(.6, 1.1), z, s, s * .85, r.uniform(-.9, .9), r.uniform(.05, .95)))
        if k in ('olive', 'moss') and r.random() < .05:
            spots.setdefault('leaves_palm', []).append((x, -.12, z, .8, .8, r.uniform(-.5, .5), r.uniform(.6, 1.2)))
    for k, v in spots.items():
        cards(m, k, 0, 30, h / 2, v)
    return m


def slat_wall(w=3.0, h=5.0, pitch=.14):
    m = MB('slat_wall')
    m.box(0, .06, 0, w, .06, h, 'gloss_black', skip='NB')
    n = int(w / pitch)
    for i in range(n):
        m.box(-w / 2 + (i + .5) * w / n, 0, 0, pitch * .55, .08, h, 'timber_dark', skip='NB')
    return m


# ------------------------------------------------------------- ceilings / cinema
def bronze_ceiling(m, x0, y0, x1, y1, z, t=1.2, seed=1):
    """Suspended dark bronze metal tiles at mixed heights (UG galleries, entrance lobby)."""
    r = random.Random(seed)
    nx, ny = max(1, round((x1 - x0) / t)), max(1, round((y1 - y0) / t))
    dx, dy = (x1 - x0) / nx, (y1 - y0) / ny
    for i in range(nx):
        for j in range(ny):
            o = r.choice((0, 0, 0, .12, .22, .32))
            cx, cy = x0 + (i + .5) * dx, y0 + (j + .5) * dy
            m.box(cx, cy, z - o - .03, dx * .985, dy * .985, .03, 'gold_mesh', skip='T')
            if (i * 3 + j * 5) % 7 == 0:
                m.poly([(cx + .10 * math.cos(a), cy + .10 * math.sin(a), z - o - .035) for a in np.linspace(0, -2 * PI, 9)[:-1]], 'light_warm')


def fringe_ring(r=2.2, drop=1.1, a0=0.0, a1=1.55 * PI, n=28):
    """Cinema lobby chandelier: bronze ring with a curtain of gold strands and a hidden warm line. z=0 at the top."""
    m = MB('fringe_ring')
    ring = lambda rr: [(rr * math.cos(t), rr * math.sin(t)) for t in np.linspace(a0, a1, n + 1)]
    m.sweep([(-.10, 0), (-.10, -.16), (.10, -.16), (.10, 0), (-.10, 0)], ring(r), 'gold')
    m.sweep([(-.11, -.06), (-.11, -.10)], ring(r), 'light_gold')
    P = ring(r - .02)
    u = 0
    for i in range(n):
        a, b = P[i], P[i + 1]
        l = math.hypot(b[0] - a[0], b[1] - a[1])
        d0, d1 = [drop * (.72 + .28 * math.sin(.5 + 3.2 * (i + k) / n)) for k in (0, 1)]
        m.add([(*a, -d0), (*b, -d1), (*b, -.15), (*a, -.15)], [(0, 1, 2, 3)], 'gold_fringe',
              uvs=[(u / 1.6, 0), ((u + l) / 1.6, 0), ((u + l) / 1.6, 1), (u / 1.6, 1)])
        u += l
    for i in range(0, n + 1, 7):
        p = ring(r)[i]
        m.box(p[0], p[1], 0, .015, .015, 1.4, 'metal_dark', skip='BT')
    return m


def banded_column(h=5.2, r=.55, pitch=.62):
    m = MB('banded_column')
    k = max(1, round(h / pitch))
    p = h / k
    for i in range(k):
        m.cyl(0, 0, i * p, r, p - .035, 'wall_white', n=24, caps='TB')
        m.cyl(0, 0, (i + 1) * p - .035, r - .045, .035, 'light_warm', n=24, caps='')
    return m


def ceiling_slot(m, a, b, z, w=.30, spots=1.5):
    """Black recessed linear slot holding small square lights, on the underside of a ceiling at height z."""
    a, b = np.array(a, float), np.array(b, float)
    d = b - a
    l = np.linalg.norm(d)
    d = d / l
    s = np.array([d[1], -d[0]]) * w / 2
    m.quad((*(b - s), z), (*(b + s), z), (*(a + s), z), (*(a - s), z), 'ceiling_dark')
    for i in range(int(l / spots)):
        p = a + d * (i + .5) * spots
        m.box(p[0], p[1], z - .02, .11, .11, .012, 'light_warm', skip='T', rz=math.atan2(d[1], d[0]))


# ------------------------------------------------------------- furniture
def chair(color='#f1f0ec'):
    m = MB('chair')
    m.box(0, 0, .43, .43, .42, .035, 'paint', color=color, bevel=.012)
    a = np.linspace(-.95, .95, 5)
    for i in range(4):
        p = [(.225 * math.sin(t), -.20 + .12 * (1 - math.cos(t))) for t in (a[i], a[i + 1])]
        q = [(*p[0], .46), (*p[1], .46), (p[1][0], p[1][1] - .05, .80), (p[0][0], p[0][1] - .05, .80)]
        for f in ((0, 1, 2, 3), (3, 2, 1, 0)):
            m.add(q, [f], 'paint', color=color, smooth=True)
    for sx in (-1, 1):
        for sy in (-1, 1):
            m.beam((sx * .16, sy * .15, .43), (sx * .20, sy * .20, 0), .02, .02, 'paint', color='#b9bcc0', skip_ends=True)
    return m


def food_table(seats=4, chair_color='#f1f0ec', top='#f4f3ef', w=.75):
    m = MB('food_table')
    m.box(0, 0, .72, w, w, .03, 'paint', color=top, bevel=.008)
    m.cyl(0, 0, .02, .03, .70, 'paint', n=6, color='#8d9196', caps='')
    m.box(0, 0, 0, .42, .42, .02, 'paint', color='#8d9196', skip='B')
    c = chair(chair_color)
    for a in {2: (0, PI), 4: (0, PI / 2, PI, 1.5 * PI)}[seats]:
        d = w / 2 + .16
        m.stamp(c, d * math.sin(a), -d * math.cos(a), 0, a)
    return m


def kiosk(w=3.2, d=2.2, theme='#24262a', accent='#c79a4b'):
    """Island kiosk: counters round a staff well, glass display tops, slim canopy ring with a sign band."""
    m = MB('kiosk')
    P, t, h = 'paint', min(.55, d * .27), 1.02
    for s in (-1, 1):
        y = s * (d / 2 - t / 2)
        m.box(0, y, .08, w, t, h - .08, P, color=theme, skip='B')
        m.box(0, y - s * .05, 0, w - .1, t - .1, .08, P, color='#101113', skip='B')
        m.box(0, y, h, w + .04, t + .04, .04, P, color='#eceae4')
        m.box(0, s * (d / 2 + .004), .22, w - .3, .02, .03, 'light_warm')
        for i in range(5):
            m.box(-w * .36 + i * w * .18, y, h + .04, .28, .28, .10 + .05 * (i % 3), P, color=(accent, '#e9e3d6', '#7a5a86')[i % 3], skip='B')
        for o in (-.22, .22):
            m.quad((-w * .45, y + o, h + .04), (w * .45, y + o, h + .04), (w * .45, y + o, h + .34), (-w * .45, y + o, h + .34), 'glass_shop')
        m.quad((-w * .45, y - .22, h + .34), (w * .45, y - .22, h + .34), (w * .45, y + .22, h + .34), (-w * .45, y + .22, h + .34), 'glass_shop')
    m.box(-w / 2 + t / 2, 0, .0, t, d - 2 * t, h, P, color=theme, skip='BNS')
    m.box(-w / 2 + t / 2, 0, h, t, d - 2 * t, .04, P, color='#eceae4', skip='NS')
    z = h + 1.42
    for sx in (-1, 1):
        for sy in (-1, 1):
            m.box(sx * (w / 2 - .06), sy * (d / 2 - .06), h, .05, .05, 1.42, P, color='#1b1c1f', skip='BT')
        m.box(0, sx * (d / 2 - .06), z, w, .1, .42, P, color=theme)
        m.box(sx * (w / 2 - .06), 0, z, .1, d - .22, .42, P, color=theme, skip='NS')
        m.box(0, sx * (d / 2 - .20), z + .02, w - .3, .04, .03, 'light_warm')
    return m


def totem(h=2.25):
    """Directory: tall black panel with rounded top corners, yellow-red-purple edge band, white lines and coloured squares."""
    m = MB('totem')
    w, r = .86, .14
    out = [(-w / 2, 0), (w / 2, 0)] + [(w / 2 - r + r * math.cos(a), h - r + r * math.sin(a)) for a in np.linspace(0, PI / 2, 6)] + \
          [(-w / 2 + r + r * math.cos(a), h - r + r * math.sin(a)) for a in np.linspace(PI / 2, PI, 6)]
    for s in (-1, 1):
        pts = [(x * -s, s * .06, z) for x, z in out]
        m.poly(pts, 'gloss_black')
    from .mb import srgb
    cc = lambda z: srgb('#f2b52c') if z > h * .7 else srgb('#d8322c') if z > h * .3 else srgb('#5f1a78')
    for i in range(len(out)):
        a, b = out[i], out[(i + 1) % len(out)]
        m.add([(a[0], -.06, a[1]), (a[0], .06, a[1]), (b[0], .06, b[1]), (b[0], -.06, b[1])], [(3, 2, 1, 0)], 'paint', ccol=[cc(b[1]), cc(b[1]), cc(a[1]), cc(a[1])])
    for s in (-1, 1):
        y = s * .066
        for i in range(11):
            z = h - .42 - i * .135
            m.box(-s * -.30, y, z, .07, .006, .07, 'paint', color=('#e0413a', '#e9a52c', '#4f9fd0', '#5fae5a', '#a04fb0')[i % 5], skip='BT')
            m.box(-s * .06 * (1 if i % 2 else -.4), y, z + .02, .34 + .10 * (i % 3), .006, .03, 'paint', color='#eceae6', skip='BT')
        m.box(0, y, h - .24, .46, .006, .07, 'paint', color='#eceae6', skip='BT')
    return m


def hanging_sign(m, x, y, z, rz=0.0, tab=True, w=1.9):
    """Black wayfinding board hung from the ceiling at height z: white pictograms, yellow level tab."""
    k = MB()
    k.box(0, 0, -.62, w, .08, .36, 'metal_dark')
    for sx in (-1, 1):
        k.box(sx * w * .4, 0, -.26, .015, .015, .26, 'metal_dark', skip='TB')
    for s in (-1, 1):
        if tab:
            k.box(-s * w * -.42, s * .044, -.60, .20, .006, .32, 'paint', color='#f0c02c', skip='BT')
        for i in range(5):
            k.box((i - 2.2) * .28, s * .044, -.52, .15, .006, .15, 'paint', color='#eceae6', skip='BT')
    m.stamp(k, x, y, z, rz)


# ------------------------------------------------------------- planting
def cards(m, mat, cx, cy, cz, spots, up=.25):
    """Leaf cards with normals bent away from (cx,cy,cz) so foliage shades as a soft volume.
    spots: (x,y,z,w,h,rz,tilt); x,y,z = the card's bottom centre."""
    V, F, UV, N = [], [], [], []
    for x, y, z, w, h, rz, tl in spots:
        R = rotz(rz) @ rotx(tl)
        q = np.array([(-w / 2, 0, 0), (w / 2, 0, 0), (w / 2, 0, h), (-w / 2, 0, h)]) @ R.T + (x, y, z)
        k = len(V)
        V += [tuple(p) for p in q] * 2
        F += [(k, k + 1, k + 2, k + 3), (k + 7, k + 6, k + 5, k + 4)]     # two single-sided cards: no black back faces
        UV += [(0, 0), (1, 0), (1, 1), (0, 1), (0, 1), (1, 1), (1, 0), (0, 0)]
        nn = []
        for p in q:
            n = np.array([p[0] - cx, p[1] - cy, p[2] - cz])
            n = n / max(np.linalg.norm(n), 1e-6) + (0, 0, up)
            nn.append(tuple(n / np.linalg.norm(n)))
        N += nn + nn[::-1]
    if V:
        m.add(V, F, mat, uvs=UV, normals=N)


def foliage_row(m, x0, y0, x1, y1, z, h=.7, depth=.6, seed=0, palms=.35, density=1.0, z1=None):
    """Mixed planting along a line (optionally raking from z to z1): hedge cards plus lady-palm fans."""
    r = random.Random(seed)
    z1 = z if z1 is None else z1
    L = math.hypot(x1 - x0, y1 - y0)
    a = math.atan2(y1 - y0, x1 - x0)
    H, Pm = [], []
    n = max(2, int(L / .55 * density))
    for i in range(n):
        t = (i + .5) / n
        zz = z + (z1 - z) * t
        for k in range(2):
            o = r.uniform(-.5, .5) * depth * .7
            x, y = x0 + (x1 - x0) * t - math.sin(a) * o, y0 + (y1 - y0) * t + math.cos(a) * o
            H.append((x, y, zz - .04, r.uniform(.85, 1.15), h * r.uniform(.65, .95), a + r.uniform(-.7, .7) + k * .9, r.uniform(-.25, .25)))
        if r.random() < palms:
            for k in range(3):
                Pm.append((x, y, zz + r.uniform(0, .15), h * r.uniform(1.1, 1.5), h * r.uniform(1.0, 1.35), r.uniform(0, PI), r.uniform(-.35, .35)))
    c = ((x0 + x1) / 2, (y0 + y1) / 2, min(z, z1) - 3)
    cards(m, 'leaves_hedge', *c, H)
    cards(m, 'leaves_palm', *c, Pm)


def planter(w=1.6, d=.7, h=.62, seed=0, palms=.9, mat='stone_dark', fh=.8):
    m = MB('planter')
    m.box(0, 0, 0, w, d, h, mat, skip='BT')
    t = .05
    rim = [(-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2)]
    m.sweep([(0, h), (-t, h), (-t, h - .08)], rim, mat, closed=True)
    m.quad(*[(x * (1 - 2 * t / w), y * (1 - 2 * t / d), h - .07) for x, y in rim], 'soil')
    foliage_row(m, -w / 2 + .15, 0, w / 2 - .15, 0, h - .08, h=fh, depth=d * .6, seed=seed, density=1.3, palms=palms)
    return m


# ------------------------------------------------------------- security, devices
def dome_camera():
    """Ceiling dome; origin at the ceiling, hangs down."""
    m = MB('camera_dome')
    m.lathe([(.055, -.055), (.075, -.05), (.078, 0)], 'paint', n=14, color='#eeeeec')
    m.lathe([(.0, -.105), (.030, -.098), (.050, -.075), (.055, -.052)], 'paint_gloss', n=14, color='#101216')
    return m


def bullet_camera():
    """Wall camera looking to -y; origin on the wall."""
    m = MB('camera_bullet')
    R = rotx(PI / 2 + .25)
    m.box(0, -.02, -.06, .10, .04, .12, 'paint', color='#e9e9e7')
    m.beam((0, -.03, 0), (0, -.12, -.02), .03, .03, 'paint', color='#e9e9e7')
    m.cyl(0, -.08, -.02, .045, .22, 'paint', n=10, color='#e9e9e7', R=R)
    m.cyl(0, -.293, -.075, .036, .012, 'paint_gloss', n=10, color='#101216', R=R)
    return m


def walkthrough_gate():
    m = MB('security_gate')
    c = '#c9ccce'
    for s in (-1, 1):
        m.box(s * .43, 0, 0, .12, .58, 2.02, 'paint', color=c, bevel=.02)
        m.box(s * .43, -.292, .4, .03, .01, 1.4, 'light_cool', skip='N')
        m.box(s * .43, 0, 0, .18, .66, .04, 'paint', color='#33363a', skip='B')
    m.box(0, 0, 2.02, .98, .58, .22, 'paint', color=c, bevel=.02)
    m.box(0, -.292, 2.08, .42, .01, .10, 'paint_gloss', color='#0e1a12', skip='N')
    m.box(.14, -.299, 2.10, .05, .006, .05, 'paint', color='#36d26a', skip='N')
    return m


def baggage_scanner():
    """X-ray machine, belt along y."""
    m = MB('baggage_scanner')
    P = 'paint'
    m.box(0, 0, .28, 1.0, 1.35, 1.05, P, color='#d3d6d8', bevel=.03)
    m.box(0, 0, .30, 1.02, .8, .22, P, color='#5a0a5c')
    m.box(0, 0, 0, .8, 1.1, .28, P, color='#33363a', skip='BT')
    for s in (-1, 1):
        m.box(0, s * .69, .72, .66, .06, .46, P, color='#1b1c1f')
        for i in range(6):
            m.box(-.27 + i * .108, s * .725, .74, .098, .012, .40, P, color='#2c2e33')
        m.box(0, s * 1.22, .62, .78, 1.1, .08, P, color='#8d9196')
        m.box(0, s * 1.22, .70, .62, 1.1, .012, 'rubber', skip='B')
        for sx in (-1, 1):
            m.box(sx * .33, s * 1.65, 0, .05, .05, .62, P, color='#8d9196', skip='BT')
    m.box(.38, .2, 1.33, .08, .08, .25, P, color='#33363a')
    m.box(.38, .15, 1.55, .52, .05, .34, 'paint_gloss', color='#0f1318')
    m.box(-.35, 0, 1.33, .10, .10, .10, P, color='#d94b2b')
    return m


def queue_barrier(n=3, pitch=1.6):
    m = MB('queue_barrier')
    for i in range(n):
        x = (i - (n - 1) / 2) * pitch
        m.cyl(x, 0, 0, .16, .025, 'steel', n=12, caps='T')
        m.cyl(x, 0, .025, .028, .95, 'steel', n=8, caps='T')
        if i:
            m.box(x - pitch / 2, 0, .86, pitch - .06, .006, .05, 'paint', color='#5a0a5c')
    return m


def reception_desk(w=2.6):
    m = MB('desk')
    m.box(0, 0, 0, w, .75, 1.05, 'stone_dark', skip='B')
    m.box(0, -.03, 1.05, w + .06, .85, .05, 'panel_pale')
    m.box(0, -.378, .15, w - .3, .008, .04, 'light_warm', skip='N')
    m.box(.5, .1, 1.10, .5, .04, .32, 'paint_gloss', color='#0f1318')
    return m
