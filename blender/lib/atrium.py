"""The signature space, modelled from docs/research/interior-match.md section 4 (photo-solved, about +/-0.15 m).
Void outlines come from data/mall.json and are snapped to these faces by levels.py.
Each part is drawn into the MB of the level that owns it, in site coordinates (e, n, h above the UG floor)."""
import json
import math
import os
import random
import numpy as np
from .mb import MB, rotz, rotx, ccw, tess
from . import kit_interior as I

PI = math.pi
Z = dict(LG=-5.4, UG=0.0, FF=4.5, SF=9.0, TF=13.5, RF=24.6, **{'4F': 18.0})
HW = 7.8                               # finished void faces
N0, N1 = 25.06, 4.26                   # north void
S0, S1 = -4.29, -23.52                 # south void
LB = 5.4                               # landing block face; blocks at n 16.4..19.9 and -16.2..-20.7
GALLERY, BRIDGE = (.12, 1.54), (.05, 1.71)      # fascia (above, below) the finished floor
KN = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'kannada.json'), encoding='utf-8'))


def kannada(m, key, x, y, z, w, mat, depth=.1):
    """Shaped Kannada line, front facing -y, left edge at x, baseline-ish at z, total width w."""
    P = KN[key]
    s = w / max(p[0] for g in P for p in g[0])
    for g in P:
        loops = [ccw(g[0])] + [ccw(h)[::-1] for h in g[1:]]
        pts, tri = tess(loops)
        m.add([(x + p[0] * s, y - depth, z + p[1] * s) for p in pts], tri, mat)
        for lp in loops:
            V, F = [], []
            n = len(lp)
            for p in lp:
                V += [(x + p[0] * s, y - depth, z + p[1] * s), (x + p[0] * s, y, z + p[1] * s)]
            for i in range(n):
                j = (i + 1) % n
                F.append((2 * i, 2 * i + 1, 2 * j + 1, 2 * j))
            m.add(V, F, mat)


def fit_text(m, s, x, y, z, w, h, mat, depth=.1, bold=0.0, res=3, color=None):
    """Text scaled to exactly w x h (cap height), left edge at x, baseline z, facing -y."""
    t = MB()
    t.text(s, 1.0, mat, depth=.1, bold=bold, align='LEFT', res=res, color=color)
    V = t.freeze().V
    c = MB()
    c.text('H', 1.0, mat, depth=.1, bold=bold, res=1)
    cap = c.freeze().V[:, 2].max()
    sx = w / (V[:, 0].max() - V[:, 0].min())
    m.stamp(t, x - V[:, 0].min() * sx, y, z, scale=(sx, depth / .1, h / cap))


# ------------------------------------------------------------- In-Cube, LG
def incube(m):
    """Stepped seating LG-UG with raking side walls, planting, lettering and the striped screen at its head."""
    z = Z['LG']
    top_n, bot_n = 11.12, 25.52
    m.stamp(I.amphitheatre(w=2 * HW), 0, bot_n, z, PI)
    for s in (-1, 1):
        I.raking_wall(m, s * (HW + .13), bot_n - .4, z + .2, top_n, 0, h=.95, face=-s, drop=1.2)
        I.foliage_row(m, s * (HW + .45), bot_n - 1, s * (HW + .45), top_n + .5, z + .95, h=.62, depth=.3, seed=7 + s, palms=.25, z1=.75)
        # Horizontal beam at UG level in front of the LG-UG escalator: lettering on its face, planter and rail on top.
        # (It only looks raked in int05 and int30; back-projecting the letters gives a constant height, and int52 shows it.)
        n_lo, n_hi, w = 28.6, 18.6, .62
        cx, cy = s * (HW + w / 2 + .02), (n_lo + n_hi) / 2
        m.box(cx, cy, -1.85, w, n_lo - n_hi, 1.97, 'panel_pale')
        t = MB()
        L = n_lo - n_hi
        I.rail_run(t, [(-L / 2, 0), (L / 2, 0)], False, .12, off=0)
        m.stamp(t, s * (HW + .10), cy, 0, PI / 2)
        I.foliage_row(m, cx + s * .08, n_lo - .3, cx + s * .08, n_hi + .3, .10, h=.62, depth=.3, seed=27 + s, palms=.15, density=1.2)
        t = MB()
        if s > 0:
            fit_text(t, 'in\u2013cube tomorrow', -3.7, 0, 0, 7.4, .60, 'sign_white', depth=.05, res=2)
            m.stamp(t, HW - .02, 20.9, -1.75, -PI / 2)
        else:
            fit_text(t, 'Inspiring Thought', -2.3, 0, 0, 4.6, .42, 'sign_white', depth=.05, res=2)
            m.stamp(t, -HW + .02, 20.1, -1.55, PI / 2)
        for n_ in (25.0, 18.4):                         # piers and planting in the opening below the beam
            m.box(s * (HW + .40), n_, z, .30, .9, -1.85 - z, 'panel_pale', skip='BT')
        I.foliage_row(m, s * (HW + 1.0), 24.4, s * (HW + 1.0), 19.5, z + .3, h=.9, depth=.5, seed=17 + s, palms=.7, z1=z + 2.6)
    # striped glass screen at the head of the seating, green planting under the pavilion counter
    n_ = top_n + .10
    m.quad((7.2, n_, .05), (-7.2, n_, .05), (-7.2, n_, 1.15), (7.2, n_, 1.15), 'glass_clear')
    for k in range(6):
        m.box(0, n_, .48 + k * .11, 14.4, .012, .045, 'glass_stripe', skip='EWTB')
    for i in range(9):
        m.box(-7.2 + i * 1.8, n_, 0, .05, .05, 1.18, 'steel', skip='B')
    for x0, x1 in ((-7.0, -4.2), (4.2, 7.0)):
        for i in range(2):
            m.stamp(I.planter(1.35, .5, .5, seed=20 + i + int(x0), palms=.8, fh=.95), x0 + .7 + i * 1.4, top_n - .35, 0)
    I.foliage_row(m, -3.9, top_n - .35, 3.9, top_n - .35, .15, h=.8, depth=.25, seed=33, palms=.2)


FIG = ('#c0392b', '#e08e2b', '#2f6f9f', '#3f8f5a', '#8f3f6f', '#e8c23a', '#2f3f5f', '#d9672f')


def mural(m, x, n0, n1, z, face, gears=False, seed=1):
    """Cut-out figures on the tall white side walls of the north hall: tangled bodies, or big figures pushing gears."""
    r = random.Random(seed)
    t = MB()
    L = abs(n1 - n0)

    def limb(p, w, c):
        for a, b in zip(p[:-1], p[1:]):
            t.beam((a[0], -.05, a[1]), (b[0], -.05, b[1]), .05, w, 'paint', color=c)
    cols = ('#c5281f', '#d9541f', '#e89a1f', '#a81f2b', '#3f9a3f', '#e0c22f') if gears else FIG
    for i in range(9 if gears else 20):
        s = r.uniform(1.0, 2.0) if gears else r.uniform(.55, .85)
        cx, cz = r.uniform(.8, L - .8), (r.uniform(.2, 1.1) if gears else r.uniform(1.4, 4.0))
        c = r.choice(cols)
        d = 1 if gears or r.random() < .5 else -1
        lean = .35 if gears else r.uniform(-.6, .6)
        hip = (cx, cz + .75 * s)
        sh = (cx + d * lean * s, hip[1] + .65 * s)
        hd = (sh[0] + d * .16 * s, sh[1] + .26 * s)
        limb([hip, sh], .30 * s, c)
        t.poly([(hd[0] + .15 * s * math.cos(a), -.08, hd[1] + .18 * s * math.sin(a)) for a in np.linspace(0, 2 * PI, 11)[:-1]], 'paint', color=c)
        limb([hip, (cx + d * .35 * s, cz + .42 * s), (cx + d * .12 * s, cz)], .15 * s, c)
        limb([hip, (cx - d * .22 * s, cz + .40 * s), (cx - d * .55 * s, cz + .12 * s)], .15 * s, c)
        limb([sh, (sh[0] + d * .34 * s, sh[1] - .10 * s), (sh[0] + d * .70 * s, sh[1] + .06 * s)], .11 * s, c)
        if gears:
            g = (hip[0] + d * .1 * s, hip[1] + .2 * s)
            for k in range(8):
                a = k * PI / 4
                t.beam((g[0], -.10, g[1]), (g[0] + .27 * s * math.cos(a), -.10, g[1] + .27 * s * math.sin(a)), .02, .05 * s, 'paint', color='#3a1a14')
            t.box(sh[0] + d * .85 * s, -.05, sh[1] - .25 * s, .4 * s, .05, .5 * s, 'paint', color=r.choice(cols))
        else:
            limb([sh, (sh[0] - d * .30 * s, sh[1] + .25 * s), (sh[0] - d * .05 * s, sh[1] + .55 * s)], .09 * s, r.choice(cols))
    m.stamp(t, x, n0 if face > 0 else n1, z, PI / 2 if face > 0 else -PI / 2)


# ------------------------------------------------------------- bridges
def bridge_soffit(m, z):
    """Underside of the central bridge: timber returns at both edges, pale ceiling with black slots between (int02, int03)."""
    zz = z - BRIDGE[1] + .012
    for a, b, mt in ((N1, N1 - .55, 'timber_dark'), (N1 - .55, S0 + .55, 'ceiling_white'), (S0 + .55, S0, 'timber_dark')):
        m.quad((-HW, a, zz), (HW, a, zz), (HW, b, zz), (-HW, b, zz), mt)
    for n_ in (-1.9, 1.9):
        I.ceiling_slot(m, (-7.2, n_), (7.2, n_), zz - .006)


def nozzles(m):
    for x in (-5.4, -3.2, -1.0, 1.0, 3.2, 5.4):
        I.air_nozzle(m, x, N1 + .04, 3.1, PI)
        I.air_nozzle(m, x, S0 - .04, 3.1, 0)
    for x in (-5.4, -3.2, 3.2, 5.4):
        I.air_nozzle(m, x, S1 + .04, 3.1, PI)


def lettering(m, level):
    """SHOP / PLAY / CONNECT, dark letters on the soffit of the west landing blocks in the north void."""
    w = {'FF': 'SHOP', 'SF': 'PLAY', 'TF': 'CONNECT'}.get(level)
    if not w:
        return
    t = MB()
    t.text(w, .46, 'gloss_black', depth=.02, res=2, spacing=1.12)
    R = np.stack([np.array([0, 1.0, 0]), np.array([0, 0, 1.0]), np.array([1.0, 0, 0])], 1)      # flat, readable from below
    m.stamp(t, -LB - .55, 18.15, Z[level] - 1.552, R=R)


# ------------------------------------------------------------- north wall: Fox in the Field
def north_wall(m, level):
    if level == 'TF':
        z = Z['TF']
        t = MB()
        le = (-6.7, -4.3, -1.9, .4, 2.7, 5.1)
        ho = [I.arch_window(t, x + .7, .2, 1.4, .7, 0, dx=.28, dz=.38, n=10, frame=.07, bar=.022, straight=1.7) for x in le]
        I.panel_xz(t, [(-HW, 0), (HW, 0), (HW, 2.96), (-HW, 2.96)], ho, -.03, 'wall_fox')
        t.box(0, .1, -1.54, 2 * HW, .24, 1.66, 'panel_pale', skip='EWN')
        fit_text(t, 'FOX IN THE FIELD', -4.5, -.14, .13, 8.1, .80, 'sign_white', depth=.12, bold=.02)
        fit_text(t, 'crafty brews | clever food', -3.1, -.03, -.37, 5.3, .25, 'paint', depth=.05, color='#77736c', res=2)
        I.fox_figure(t, 4.35, -.12, .12, 1.18)
        m.stamp(t, 0, N0, z)
    elif level == '4F':
        z = Z['4F']
        t = MB()
        out = I.arch_window(t, -.05, .3, 13.1, 4.0, 0, dx=.70, dz=.80, n=36)
        I.panel_xz(t, [(-HW, 0), (HW, 0), (HW, 5.4), (-HW, 5.4)], [out], -.03, 'wall_fox')
        t.box(0, .1, -1.54, 2 * HW, .24, 1.66, 'panel_pale', skip='EWN')
        I.moon_disc(t, -4.0, -.12, 1.35, r=.88)
        kannada(t, 'fox', -3.1, -.10, .20, 7.4, 'sign_white')
        m.stamp(t, 0, N0, z)


# ------------------------------------------------------------- south wall
ARCH = ('#e9b92a', '#d9487f', '#3f7fd0', '#4fae5a')


def play_window(m, L, h=3.5, step=2.75, r=1.12):
    """Play 'N' Learn glass with tall round arches outlined in yellow, pink, blue and green. x centred, faces -y."""
    m.quad((-L / 2, .05, 0), (L / 2, .05, 0), (L / 2, .05, h), (-L / 2, .05, h), 'glass_clear')
    n = int(L / step)
    for i in range(n):
        x = (i - (n - 1) / 2) * step
        p = [(x - r, 0, .0)] + [(x - r * math.cos(a), 0, h - .25 - r + r * math.sin(a)) for a in np.linspace(0, PI, 13)] + [(x + r, 0, .0)]
        for a, b in zip(p[:-1], p[1:]):
            m.beam(a, b, .16, .13, 'paint', color=ARCH[i % 4])
    for z in (.9,):
        m.box(0, .04, z, L, .02, .03, 'steel')
    m.box(0, .05, h, L, .14, .12, 'wall_white')


def south_wall(m, level):
    """TF: red Hamleys panel (name drawn by the app). 4F: Play 'N' Learn window above it. Faces north."""
    z = Z[level]
    t = MB()
    if level == 'TF':
        t.box(0, .12, -1.54, 2 * HW, .24, 1.66, 'panel_pale', skip='EWN')
        t.box(0, .15, .12, 2 * HW, .20, 2.80, 'red_gloss', skip='EWN')
        for s in (-1, 1):                               # two lit pictures
            t.box(s * 5.2, .02, .55, 3.3, .06, 1.7, 'paint', color='#e6e9ea', skip='N')
            t.box(s * 5.2, .015, .60, 3.2, .06, 1.6, 'paint', color='#8fc3dc', skip='N')
            t.box(s * 5.2, .01, .60, 3.2, .06, .55, 'paint', color='#f0ead8', skip='N')
            t.ellipsoid(s * 5.2, .0, 1.35, .42, .05, .55, 'paint', n=10, m=6, color='#c98a45')
            x = s * 2.45                                # toy soldiers
            t.box(x, 0, .55, .34, .08, .62, 'paint', color='#1b1b1f', skip='N')
            t.box(x, 0, 1.17, .40, .09, .55, 'paint', color='#d2272c', skip='N')
            t.box(x, 0, 1.72, .22, .09, .24, 'paint', color='#e8b48c', skip='N')
            t.box(x, 0, 1.96, .26, .09, .32, 'paint', color='#1b1b1f', skip='N')
            for q in (-1, 1):
                t.beam((x + q * .2, 0, 1.62), (x + q * .5, 0, 1.85), .08, .12, 'paint', color='#d2272c')
        t.box(0, .12, 2.92, 2 * HW, .24, .06, 'panel_pale', skip='EWN')
    else:
        t.box(0, .12, -1.60, 2 * HW, .24, 1.72, 'panel_pale', skip='EWN')
        k = MB()
        play_window(k, 2 * HW)
        t.stamp(k, 0, .06, .12)
        t.box(0, .12, 3.74, 2 * HW, .24, 1.70, 'panel_pale', skip='EWN')
    m.stamp(t, 0, S1, z, PI)


# ------------------------------------------------------------- east wall (closed on TF and 4F)
def east_wall(m, level):
    z = Z[level]
    if level == '4F':
        m.wall([(HW + .02, N0), (HW + .02, S1)], z, z + 5.4, 'panel_pale')
        return
    m.wall([(HW, N0), (HW, S1)], z - 1.54, z + 4.5, 'panel_pale')

    def on(n0, n1, zz, mb, out=.04):                    # centre an element over n1..n0, facing west
        m.stamp(mb, HW - out, (n0 + n1) / 2, zz, -PI / 2)
    on(6.8, 2.7, z + .10, I.slat_wall(4.1, 9.7))
    p = MB()                                            # black glass portal with a dark open mouth
    p.box(0, 0, 0, 10.1, .16, 3.3, 'gloss_black', skip='N')
    p.quad((-3.9, -.09, 0), (.9, -.09, 0), (.9, -.09, 2.7), (-3.9, -.09, 2.7), 'mouth_dark')
    for x in (-3.95, .95):
        p.box(x, -.10, 0, .07, .06, 2.75, 'steel')
    p.box(-1.5, -.10, 2.72, 5.0, .06, .05, 'light_gold')
    on(2.7, -7.4, z + .02, p)
    s = MB()                                            # white panel with the rose-gold name
    s.box(0, 0, 0, 10.3, .22, 3.3, 'cream', skip='N')
    kannada(s, 'cinepolis', -4.6, -.11, 1.15, 4.9, 'copper', depth=.14)
    fit_text(s, 'cinépolis', .75, -.11, 1.32, 3.9, .95, 'copper', depth=.14, bold=.02)
    on(2.8, -7.5, z + 3.35, s)
    d = MB()                                            # LED on the black glass, south of the door
    d.box(0, 0, 0, 3.5, .60, 4.2, 'gloss_black', skip='N')
    d.quad((-1.62, -.31, .13), (1.62, -.31, .13), (1.62, -.31, 4.07), (-1.62, -.31, 4.07), 'screen_led', uvs=[(0, 0), (.7, 0), (.7, 1), (0, 1)])
    on(-3.8, -7.3, z + .75, d, .30)
    on(-7.7, S1, z + .12, I.living_wall(-7.7 - S1, 9.7), .14)
    b = MB()                                            # projecting billboard box over the north void
    b.box(0, 0, 0, 13.0, .9, 6.0, 'metal_grey', skip='N')
    b.quad((-6.4, -.46, .1), (6.4, -.46, .1), (6.4, -.46, 5.9), (-6.4, -.46, 5.9), 'billboard_a', uvs=[(0, .02), (1, .02), (1, .98), (0, .98)])
    on(22.0, 9.0, 15.0, b, .45)


# ------------------------------------------------------------- west side of the 4F storey
def west_wall(m):
    z = Z['4F']
    m.wall([(-HW, S1), (-HW, S0)], z - 1.54, z + .12, 'panel_pale')
    m.wall([(-HW, 4.9), (-HW, N0)], z - 1.54, z + .12, 'panel_pale')
    p = MB()
    play_window(p, -4.4 - S1)
    m.stamp(p, -HW - .02, (S1 - 4.4) / 2, z + .12, PI / 2)
    m.wall([(-HW, S1), (-HW, S0)], z + 3.70, z + 5.4, 'panel_pale')
    t = MB()                                            # Timezone corner: timber, black and red angular cladding
    L = N0 - 4.9
    t.box(0, 0, 0, L, .30, 5.3, 'gloss_black', skip='N')
    t.box(0, -.17, 0, L, .04, .95, 'wood_panel', skip='N')
    t.box(0, -.18, 4.3, L, .05, .5, 'paint', color='#e0a51f', skip='N')
    for x0, x1, x2, zt in ((-9.6, -5.6, -8.7, 4.1), (-3.8, .6, -.4, 3.8), (2.2, 5.4, 5.1, 4.2), (6.2, 9.8, 7.4, 3.4)):
        t.add([(x0, -.20, 1.0), (x1, -.20, 1.0), (x2, -.20, zt)], [(0, 1, 2)], 'red_gloss')
    m.stamp(t, -HW + .02, (N0 + 4.9) / 2, z + .12, PI / 2)


# ------------------------------------------------------------- roof
def roof(m):
    c = (N0 + S1) / 2
    L = N0 - S1
    m.stamp(I.skylight(length=L + .4, width=16.0), 0, c, Z['RF'] + .1)
    r = [(-HW, S1), (HW, S1), (HW, N0), (-HW, N0)]
    m.sweep([(0, .9), (0, -1.2), (.6, -1.2)], r, 'panel_pale', closed=True, caps=False, z=Z['RF'])
    # lip that narrows the lit opening, carrying one square floodlight per truss bay
    for s in (-1, 1):
        m.box(s * (HW - .30), c, Z['RF'] - .12, .62, L, .24, 'panel_pale', skip='')
        k = round(L / 2.18)
        for i in range(k):
            n_ = S1 + (i + .5) * L / k
            m.box(s * 6.98, n_, Z['RF'] - .06, .30, .05, .05, 'metal_dark')
            m.box(s * 6.78, n_, Z['RF'] - .22, .16, .30, .26, 'metal_dark')
            m.box(s * 6.78, n_, Z['RF'] - .235, .12, .24, .012, 'light_warm', skip='T')
    for i, n_ in enumerate((-14.8, -6.1, 2.6, 11.4, 20.1)):
        for x in ((-3.4, 3.4) if i % 2 else (0,)):
            m.box(x, n_, Z['RF'] + .1, .02, .02, .5, 'metal_dark', skip='TB')
            m.cyl(x, n_, Z['RF'] - .02, .14, .14, 'metal_dark', n=10, r2=.06, caps='')
            m.cyl(x, n_, Z['RF'] - .01, .11, .02, 'light_warm', n=10, caps='B')
