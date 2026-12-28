"""The mall exterior, node by node. Every number comes from solved.json (joint photo solve), data/mall.json (plans) or is
marked as judged. Coordinates e, n, z in metres, UG floor = 0."""
import json
import math
import os
import random
import numpy as np
from lib import materials as M
from lib.mb import MB, rotz, rotx, tess, ccw, arc_pts
from lib import kit_exterior as K
from lib.kit_interior import foliage_row
from .xface import Face, FRAME, DARK, LOUV, PI
from .xmat import flatten

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
SOL = json.load(open(os.path.join(HERE, 'solved.json')))
Q = SOL['struct']
MALL = json.load(open(os.path.join(ROOT, 'data', 'mall.json'), encoding='utf-8'))
AREA = {a['id']: a for a in MALL['areas']}
S0, S1 = SOL['S0'], SOL['S1']
SL = math.hypot(1, S1)
T, zA, zB, zC, zD, GW = Q['T'], Q['a'], Q['b'], Q['c'], Q['d'], Q['gw']
LG, RF = -5.4, 24.6
XE, YN = 56.56, 47.87                      # plan wall lines (stair blocks 56.53, cores 47.85)
XW = -67.72
sline = lambda e: S0 + S1 * e
SW, SE, NE = (XW, sline(XW)), (XE, sline(XE)), (XE, YN)
kSE = 1 / math.tan(math.radians(90 - math.degrees(math.atan(-S1))) / 2)     # corner extension per metre of projection
kSW = 1 / math.tan(math.radians(90 + math.degrees(math.atan(-S1))) / 2)
P = 'paint'
TONES = (('#e9e7e3', '#c9c5c0'), ('#3a3d42', '#6b6f74'), ('#ebe9e4', '#b9b4ad'), ('#d8d5cf', '#a29d97'), ('#55585c', '#8b8e91'), ('#efede8', '#cbc7c1'))


# Facade states: the app shows ext_state_2026 (default) or ext_wraps_2023; cladding behind both stays in the facade nodes
ST = dict(new=MB('ext_state_2026'), old=MB('ext_wraps_2023'))


def old(f): return f.on(ST['old'])
def new(f): return f.on(ST['new'])


def clad(f, u0, u1, z0, z1, d, x0=0.0, x1=0.0, first=0):
    s0, s1 = sorted((f.s(u0), f.s(u1)))
    s0 -= x0; s1 += x1
    k = max(1, round((s1 - s0) / 6.5)); w = (s1 - s0) / k
    for i in range(k):
        f.box(s0 + i * w + .02, s0 + (i + 1) * w - .02, z0 + .02, z1 - .02, d, ('x_clad_blue', 'x_clad_taupe')[(i + first) % 2])


def wrap23(f, u0, u1, z0, z1, d, mat='em_wrap', joints=(), x0=0.0, x1=0.0, **k):
    clad(f, u0, u1, z0, z1, d - .08, x0, x1, first=int(z0 > 8))
    old(f).wrap(u0, u1, z0, z1, d, mat, joints, x0=x0, x1=x1, **k)


def screens(f, u0, u1, z0, z1, d, width=5.2, seed=0):
    """Lit advertising screens: dark frame, coloured field and two plain blocks. No artwork, no logos."""
    s0, s1 = sorted((f.s(u0), f.s(u1)))
    k = max(1, round((s1 - s0) / width)); w = (s1 - s0) / k
    for i in range(k):
        a, b = s0 + i * w + .18, s0 + (i + 1) * w - .18
        mat = ('em_ad_warm', 'em_ad_teal', 'em_ad_cream', 'em_ad_rose')[(i * 3 + seed) % 4]
        f.box(a, b, z0 + .35, z1 - .35, d, 'paint', color='#14171a', front=mat)
        q = (b - a)
        f.quad(a + q * .10, a + q * .46, z0 + .9, z1 - .9, d + .006, ('em_ad_cream', 'em_ad_rose', 'em_ad_teal', 'em_ad_warm')[(i + seed) % 4])
        f.quad(a + q * .56, a + q * .90, z0 + 1.2, z0 + 1.75, d + .006, 'em_sign')


def flecks(f, u0, u1, z0, z1, d, n, seed):
    r = random.Random(seed)
    s0, s1 = sorted((f.s(u0), f.s(u1)))
    for i in range(n):
        f.petal(r.uniform(s0 + .6, s1 - .6), r.uniform(z0 + .6, z1 - .6), r.uniform(.25, .7), r.uniform(.10, .22), r.uniform(0, 6.3), d, 1, (s0, s1, z0, z1))


def state_2026_south(f):
    n = new(f)
    a, b = XW + 23 / SL, XW + 60 / SL
    n.wrap(a, b, zA, T, dL + .05, 'em_wrap_2026', [a + (b - a) / 3, a + 2 * (b - a) / 3])
    flecks(n, a, b, zA, T, dL + .065, 46, 5)
    screens(n, XW + 1 / SL, XW + 31 / SL, zD, zC, dL + .02)
    screens(n, XW + 102 / SL, XE - .3, zD, zC, dD + .03, seed=2)
    n.logo(35.4, 38.0, 8.0, 10.2, 20.6, 18.9, dA + .02, kn=True, r=1.5)
    n.box(n.s(16.0), n.s(XE), zD - .14, zD - .03, dD + .06, 'em_wash', back=dB)


def state_2026_east(f):
    n = new(f)
    n.wrap(-15.0, 18.0, zA + .02, T - .35, dBox + .05, 'em_wrap_2026', [-4.0, 7.0])
    flecks(n, -15.0, 18.0, zA + .02, T - .35, dBox + .065, 34, 9)
    screens(n, -54.0, -28.0, zD, zC, dD + .03, seed=1)
    n.box(n.s(SE[1]), n.s(-15.3), zD - .14, zD - .03, dD + .06, 'em_wash', back=dB)


def hedge(L, h=.7, depth=.6, seed=0, palms=.0):
    """Hedge strip along x, centred, standing on z = 0."""
    m = MB('hedge'); foliage_row(m, -L / 2, 0, L / 2, 0, 0, h=h, depth=depth, seed=seed, palms=palms, density=1.5)
    return m


def south(m): return Face(m, SW, SE, lambda e: (e - XW) * SL)
def east(m): return Face(m, SE, NE, lambda n: n - SE[1])
def north(m): return Face(m, NE, (-51.7, YN), lambda e: XE - e)
def west(m): return Face(m, (XW, -16.4), SW, lambda n: -16.4 - n)
def wall(m, a, b): return Face(m, a, b)


# projections: solved values, light boxes and the proud disc panel a little deeper because ext01 and ext25 show their side
dA, dL, dB, dC, dD, dK, dBox, dP = .46, .62, .26, .46, .36, .82, 1.35, .56


# ================================================================ SOUTH
def facade_south():
    m = MB('ext_facade_south'); f = south(m)
    eSE = XE
    # dark shell behind the cladding, open at the portal and the two glazed strips above it
    Pw, Pe = Q['Pw'], Q['Pe']
    f.quad(0, f.s(Pw), zD, T, 0, P, color=DARK)
    f.quad(f.s(Pe), f.len, zD, T, 0, P, color=DARK)
    f.quad(f.s(Pw), f.s(Pe), zA, T, 0, P, color=DARK)
    # ---- top band
    J = [Q[k] for k in ('AJ1', 'AJ2', 'AJ3', 'AJ4')]
    wrap23(f, XW, Q['A5'], zA, T, dL, 'em_lightbox', J, x0=dL * kSW, seams=4,
           blossoms=[(-57.0, 20.4, 1.5, .6), (-22.2, 23.4, 1.6, 1.1), (-46.6, 19.6, 1.2, 2.0)])
    f.logo(-67.0, -65.6, 5.4, 6.1, 21.75, 20.55, dL, r=1.05)
    old(f).logo(-18.9, -17.1, 6.3, 7.2, 21.75, 20.45, dL, r=1.15)
    f.panel(Q['A5'], Q['A6'], zA, T, dA)
    f.louvre(Q['A6'], Q['A7'], zA, T, d=.62)
    wrap23(f, Q['A7'], Q['A8'], zA, T, dA + .06, 'em_wrap', blossoms=[(5.6, 19.0, 3.3, .35), (19.2, 25.0, 2.6, 1.0)])
    f.louvre(Q['A8'], Q['A9'], zA, GW + .3, d=.40)
    f.panel(Q['A8'] + .05, eSE, GW, T, dA, x1=dA * kSE, lip=False)
    wrap23(f, Q['A9'], eSE, zA, GW, dA + .02, 'em_wrap', x1=(dA + .02) * kSE)
    old(f).logo(35.4, 38.0, 8.8, 9.9, 20.6, 18.9, dA + .02, r=1.5)
    # ---- band b..a
    f.panel(XW, Q['B1'], zB, zA, dB, x0=dB * kSW)
    f.louvre(Q['B1'], Q['B2'], zB, zA)
    f.panel(Q['B2'], Q['B3'], zB, zA, dB)
    f.louvre(Q['B3'], Q['B4'], zB, zA)
    f.panel(Q['B4'], Pw, zB, zA, dB, 'M')
    f.panel(Pe, Q['Bb'], zB, zA, dB, 'M')
    f.panel(Q['Bb'], eSE, zB, zA, dB, x1=dB * kSE)
    # ---- band c..b: proud disc panel, LED screen, louvres
    f.panel(XW, Q['Cd'], zC, zB, dK, x0=dK * kSW)
    for i in range(12):
        f.disc(-66.0 + i * 4.41, 10.85, 1.0, dK, *TONES[(i * 5) % 6])
    f.louvre(Q['Cd'], Pw, zC, zB)
    f.panel(Pe, Q['C1'], zC, zB, dB, 'M')
    f.louvre(Q['C1'], Q['C2'], zC, zB, pitch=.5)
    f.panel(Q['C2'], Q['C3'], zC, zB, dB)
    f.louvre(Q['C3'], Q['C4'], zC, zB, pitch=.33)
    f.panel(Q['C4'], eSE, zC, zB, dC, 'M', x1=dC * kSE)
    L0, L1, Lt, Lb = Q['L0'], Q['L1'], Q['Lt'], Q['Lb']
    s0, s1 = f.s(L0), f.s(L1)
    f.box(s0 - .14, s1 + .14, Lb - .16, Lt + .14, .60, P, color='#17191b')
    p = f.p
    m.add([p(s0, .612, Lb), p(s1, .612, Lb), p(s1, .612, Lt), p(s0, .612, Lt)], [(0, 1, 2, 3)], 'em_led', uvs=[(0, 0), (1, 0), (1, 1), (0, 1)])
    f.logo(13.5, 14.35, 4.1, 4.5, 13.15, 12.4, .62, r=.72)
    rect = (s0, s1, Lb, Lt)
    old(f).blossom(f.s(L0 + .2), 11.6, 1.5, .62, .4, rect); f.blossom(f.s(L1 - .1), 14.6, 1.3, .62, 1.0, rect, 1)
    # ---- band d..c: wraps
    wrap23(f, XW, Q['Dw'], zD, zC, dL, 'em_lightbox', [Q['DJ']], x0=dL * kSW, seams=4, blossoms=[(-48.8, 7.6, 1.3, .7), (-37.0, 4.3, 1.3, .3)])
    old(f).logo(-64.0, -62.3, 7.2, 8.2, 5.65, 4.25, dL, r=1.35)
    wrap23(f, Q['Dw'], Q['Dp'], zD, zC, dD, 'em_wrap', blossoms=[(-34.4, 3.9, 1.3, 1.2), (-25.7, 7.5, 1.5, .9), (-16.8, 4.3, 1.9, .35), (-7.9, 7.2, 1.5, 1.5)])
    wrap23(f, Q['Dq'], Q['Dj'], zD, zC, dD, 'em_wrap', blossoms=[(12.4, 8.2, 1.7, 1.25), (24.9, 4.2, 1.7, .5)])
    wrap23(f, Q['Dj'], eSE, zD, zC, dD + .02, 'em_wrap', x1=(dD + .02) * kSE)
    old(f).logo(40.3, 42.2, 6.3, 7.9, 6.5, 4.6, dD + .02, kn=True, r=1.1)
    # violet wash lines under the light boxes (ext01, ext10)
    for z, a, b in ((zA - .10, XW, Q['B1'] - .3), (zB + .02, XW, Q['B1'] - .3)):
        old(f).box(f.s(a), f.s(b), z, z + .07, dL if z > 15 else dK - .1, 'em_wash', back=dB)
    # ---- red window strip and the second floor windows above the canopy
    a, b = f.s(Pw), f.s(Pe)
    f.quad(a, b, zB - .35, zA, -.30, P, color='#15191b')
    f.box(a, b, zA - .72, zA, .30, P, color='#3f464a')
    f.box(a, b, 12.75, 13.62, .30, P, color='#3f464a')
    f.quad(a + .1, a + 1.25, 13.62, zA - .72, .08, 'x_glass_lite')
    f.quad(b - 1.35, b - .1, 13.62, zA - .72, .08, 'x_glass_lite')
    f.quad(a + 1.25, b - 1.35, 13.62, zA - .72, .08, 'em_red')
    n = 13
    for i in range(n + 1):
        c = a + 1.25 + (b - a - 2.6) * i / n
        f.box(c - .03, c + .03, 13.62, zA - .72, .13, P, color='#2a1a1d', skip='TB')
    for c in (a + .08, b - .08):
        f.box(c - .08, c + .08, 13.55, zA - .7, .2, P, color='#3f464a', skip='TB')
    f.glazing(Pw, Pe, zC + .3, 12.75, .02, 1.48, 'em_shop')
    # soffit over the stepped west end and under the overhanging south-east corner
    pts = [SW, (-26.6, sline(-26.6)), (-26.6, -34.3), (-38.7, -34.3), (-38.7, -31.25), (-50.9, -31.25), (-50.9, -24.75), (XW, -24.75)]
    q, tri = tess([ccw(pts)])
    m.add([(x, y, zD) for x, y in q], [t[::-1] for t in tri], P, color='#3a3f43')
    q, tri = tess([ccw([(50.6, sline(50.6)), SE, (XE, -44.55), (50.6, -44.55)])])
    m.add([(x, y, zD) for x, y in q], [t[::-1] for t in tri], P, color='#3a3f43')
    south_base(m, f)
    state_2026_south(f)
    return m


def south_base(m, f):
    """Ground storey: from the lower west lobby (z about -4.2) up to the entrance plaza (0) and down again to the SE gate (-2)."""
    g0 = -4.6
    # west lobby: glass on two levels behind three dark columns
    w = wall(m, (XW, -24.75), (-50.9, -24.75))
    w.glazing(0, w.len, -.25, zD, 0, 2.1, 'em_shop')
    w.quad(0, w.len, -1.35, -.25, .02, P, color=FRAME)
    w.glazing(0, w.len, g0, -1.35, 0, 2.1, 'em_shop')
    v = wall(m, (XW, -18.0), (XW, -24.75))
    v.glazing(0, v.len, -.25, zD, -.05, 2.2, 'em_shop'); v.quad(0, v.len, -1.35, -.25, 0, P, color=FRAME); v.glazing(0, v.len, g0, -1.35, -.05, 2.2, 'em_shop')
    for e in (-67.15, -58.9, -50.6):
        n = sline(e) + .62
        m.box(e, n, g0, 1.15, 1.15, zD - g0, P, color='#4a4f53', skip='TB')
    f.box(f.s(-67.0), f.s(-50.6), -1.35, -.25, -.15, P, back=-1.1, color=FRAME)                   # first-floor edge between the columns
    # the two steps behind the diagonal, with display windows
    for (a, b, w0, w1) in (((-50.9, -31.22), (-38.73, -31.22), 2.8, 9.3), ((-38.73, -34.26), (-26.65, -34.26), 2.7, 8.8)):
        s = wall(m, a, b)
        s.quad(0, w0, g0, zD, 0, 'x_clad_taupe'); s.quad(w1, s.len, g0, zD, 0, 'x_clad_taupe')
        s.quad(w0, w1, g0, .25, 0, 'x_clad_taupe'); s.quad(w0, w1, 2.95, zD, 0, 'x_clad_taupe')
        s.glazing(w0, w1, .25, 2.95, -.12, 1.6, 'em_shop')
    for a, b in (((-50.9, -24.75), (-50.9, -31.22)), ((-38.73, -31.22), (-38.73, -34.26)), ((-26.65, -34.26), (-26.65, sline(-26.65)))):
        wall(m, a, b).quad(0, abs(a[1] - b[1]), g0, zD, 0, 'x_clad_taupe')
    # along the diagonal
    def cl(a, b, z0, k='x_clad_taupe', d=0.0): f.quad(f.s(a), f.s(b), z0, zD, d, k)
    cl(-26.65, -14.5, -2.2)
    f.box(f.s(-26.4), f.s(-24.2), -.1, 2.45, .06, P, color='#c9c8c2')                             # pale service door (ext06)
    f.box(f.s(-16.4), f.s(-14.6), .3, 2.9, .10, 'em_red')                                         # poster beside the shop
    f.glazing(-14.4, -9.2, 0, zD, -.02, 1.3, 'em_shop')
    f.glazing(9.25, 15.95, 0, zD, -.02, 1.35, 'em_shop')
    cl(15.95, 23.3, -.9)
    f.box(f.s(16.6), f.s(19.3), 0, 2.45, .06, P, color='#c9c8c2')
    f.box(f.s(23.3), f.s(24.0), -1.2, zD, .12, P, color=FRAME, skip='TB')
    f.glazing(24.0, 48.4, -1.0, zD, .02, 1.22, 'em_shop', rails=(-.35,))
    f.quad(f.s(23.3), f.s(50.6), -2.6, -1.0, .06, P, color='#5a5f62')
    cl(48.4, 50.6, -2.6)
    # open corner under the overhang: louvred gates set back from both faces
    for a, b in (((50.55, sline(50.55)), (56.5, -44.75)),):
        w = wall(m, a, b)
        w.quad(0, w.len, -2.6, zD, 0, P, color='#1a1e20')
        for i in range(17):
            z = -1.9 + i * .30
            w.box(0, w.len, z, z + .17, .09, P, color='#5c6467', skip='LR')
        for i in range(4):
            c = w.len * i / 3
            w.box(c - .06, c + .06, -2.4, zD, .13, P, color='#6c7477', skip='TB')
        w.quad(0, w.len, -2.9, -2.0, .16, P, color='#c4cfc8')


# ================================================================ EAST
def facade_east():
    m = MB('ext_facade_east'); f = east(m)
    n0 = SE[1]
    f.quad(0, f.len, zD, T, 0, P, color=DARK)
    E = Q
    # ---- top
    wrap23(f, n0, E['E1'], zA, T - .02, dA + .02, 'em_wrap', x0=(dA + .02) * kSE)
    old(f).logo(-51.3, -49.7, 7.1, 8.5, 21.55, 20.1, dA + .02, r=1.35)
    trellis(f, E['E1'], E['E2'])
    f.panel(E['E2'], E['E3'], zA, T, dBox - .12, 'M')
    old(f).wrap(E['E2'] + .05, E['E3'] - .05, zA + .02, T - .35, dBox, 'em_wrap', blossoms=[(-13.3, 24.4, 2.4, .8), (14.6, 19.0, 2.4, 1.2)])
    wrap23(f, E['E3'], E['E4'], zA, T - .55, dA, 'em_wrap', blossoms=[(25.6, 24.0, 2.7, 1.15), (33.4, 18.2, 1.8, .9), (19.6, 18.6, 1.9, .6), (39.2, 21.6, 2.8, 1.8)])
    f.panel(E['E4'], NE[1], zA, T, dA + .16, x1=dA + .16)
    # ---- b..a
    f.louvre(n0 - dB, E['F1'], zB, zA, d=.40, pitch=.5)
    f.panel(E['F1'], E['F2'], zB, zA, dB + .14)
    for i in range(10):
        f.disc(-45.8 + i * 2.985, 15.68, .98, dB + .14, *TONES[(i * 5 + 2) % 6])
    f.box(f.s(E['F2']), f.s(E['F3']), zB, zA, .12, P, color='#2c3235')
    for i in range(24):
        c = f.s(E['F2']) + (i + .5) * (E['F3'] - E['F2']) / 24
        f.box(c - .05, c + .05, zB, zA, .26, P, color=LOUV, skip='TB', back=.1)
    f.panel(E['F3'], E['F4'], zB, zA, dB, 'M')
    f.louvre(E['F4'], E['F5'], zB, zA)
    f.panel(E['F5'], E['F6'], zB, zA, dB)
    f.louvre(E['F6'], E['F7'], zB, zA, pitch=.36)
    f.panel(E['F7'], NE[1], zB, zA, dB, 'M', x1=dB)
    # ---- c..b
    f.panel(n0, E['G1'], zC, zB, dC, 'M', x0=dC * kSE)
    f.louvre(E['G1'], E['G2'], zC, zB)
    f.panel(E['G2'], E['G3'], zC, zB, dB, 'M')
    f.louvre(E['G3'], E['G4'], zC, zB)
    f.panel(E['G4'], E['G5'], zC, zB, dB)
    f.louvre(E['G5'], E['G6'], zC, zB, pitch=.4)
    f.panel(E['G6'], E['G7'], zC, zB, 1.0, 'M')
    for u in (20.4, 25.2, 32.0):                                                                  # three dark slots (ext33)
        f.box(f.s(u), f.s(u + 2.0), zB - .72, zB - .10, 1.02, P, color='#141719')
    f.louvre(E['G7'], E['G8'], zC, zB, pitch=.5)
    wrap23(f, E['G8'], NE[1], zC, zB, dP, 'em_wrap', x1=dP, blossoms=[(43.7, 12.2, 1.5, .8), (46.6, 9.2, 1.1, .2)])
    # ---- d..c
    wrap23(f, n0, E['H1'], zD, zC, dD, 'em_wrap', x0=dD * kSE, blossoms=[(-52.2, 7.5, 2.0, .5), (-47.0, 3.9, 1.8, 1.2), (-39.0, 8.4, 1.5, .8), (-31.0, 4.2, 1.6, .4)])
    f.panel(E['H1'], -18.9, zD, zC, dB, 'M')
    f.louvre(-18.9, -17.3, zD, zC, pitch=.4)
    f.panel(-17.3, -15.3, zD, zC, dB, 'M')
    # entrance glazing under the flat canopy, -15.3..12.4
    f.glazing(-15.3, 12.6, 4.2, zC, .02, 2.3, 'em_shop')
    f.box(f.s(-15.3), f.s(12.6), 3.1, 4.2, .55, P, color=FRAME)
    f.panel(12.6, E['H5'], zD, zC, dC, 'M')
    f.louvre(E['H5'], E['H6'], zD, zC)
    f.panel(E['H6'], E['I3'], zD, zC, dB)
    f.panel(E['I3'], NE[1], zD, zC, dB + .06, 'M', x1=dB + .06)
    east_canopy(m, f)
    state_2026_east(f)
    # ---- below d
    f.quad(f.s(-44.6), f.s(-15.3), -5.4, zD, 0, 'x_clad_taupe')
    f.quad(f.s(-44.6), f.s(-15.3), -5.4, -2.0, .10, P, color='#cfd6cf')
    f.box(f.s(-41.5), f.s(-22.0), -3.6, -1.75, 1.5, P, color='#cfd6cf')                            # planter along the drive (ext05)
    for i in range(12):
        x, y, _ = f.p(f.s(-40.6 + i * 1.6), .85, 0); m.stamp(K.shrub(i, .55), x, y, -1.8)
    f.glazing(-15.3, 12.6, 0, 3.1, .02, 1.9, 'em_shop')
    f.quad(f.s(-15.3), f.s(12.6), -5.4, 0, 0, P, color='#7d8284')
    f.quad(f.s(12.6), f.len, -5.4, zD, 0, P, color=DARK)
    f.panel(12.6, E['I1'], -1.3, zD, dB)
    f.louvre(E['I1'], E['I2'], -1.3, zD)
    f.panel(E['I2'], E['I3'], -1.3, zD, dB, 'M')
    f.louvre(E['I3'], E['I4'], -1.9, zD)
    f.panel(E['I4'], NE[1], -1.3, zD, dB, x1=dB)
    f.quad(f.s(12.6), f.len + .1, -5.4, -1.3, .12, P, color='#cfd6cf')
    return m


def trellis(f, a, b):
    """Open steel trellis with five blank tenant boards, no logos (ext03, ext05)."""
    s0, s1 = f.s(a), f.s(b)
    f.quad(s0, s1, zA, T, .02, P, color='#6b655c')
    n = 22
    for i in range(n + 1):
        c = s0 + (s1 - s0) * i / n
        f.box(c - .05, c + .05, zA, T, .30, P, color='#b5ab9b', back=.18, skip='TB')
    for i in range(8):
        z = zA + .3 + i * (T - zA - .6) / 7
        f.box(s0, s1, z - .05, z + .05, .22, P, color='#a49a8a', back=.10, skip='LR')
    for u0, u1, z0, z1, c in ((-35.3, -29.7, 22.1, 26.2, '#7a4d3c'), (-35.2, -30.2, 18.9, 21.8, '#a92a2f'), (-28.4, -23.9, 19.0, 21.5, '#cfcac4'), (-24.9, -16.9, 22.0, 26.2, '#1d2f63')):
        f.box(f.s(u0), f.s(u1), z0, z1, .48, P, color=c, back=.28)
        f.box(f.s(u0) + .5, f.s(u1) - .5, z0 + (z1 - z0) * .40, z0 + (z1 - z0) * .60, .50, 'em_sign', back=.47)


def east_canopy(m, f):
    a, b, z, d = f.s(-14.3), f.s(14.2), zC + .05, 3.75
    f.box(a, b, z, z + .34, d, P, color='#aeb3b1')
    k = 48
    for i in range(k):
        c = a + (i + .5) * (b - a) / k
        f.box(c - .10, c + .10, z - .14, z, d + .10, P, color='#454c50', skip='T')
    # vaulted glass canopies over the doors, deck level (ext03, ext04)
    for u0, u1 in ((-12.6, -3.6), (3.8, 13.0)):
        s0, s1 = f.s(u0), f.s(u1)
        n = 9
        prof = [(s0 + (s1 - s0) * i / n, 2.9 + 1.05 * math.sin(PI * i / n)) for i in range(n + 1)]
        for (sa, za), (sb, zb) in zip(prof[:-1], prof[1:]):
            m.quad(f.p(sa, 6.0, za), f.p(sb, 6.0, zb), f.p(sb, .5, zb), f.p(sa, .5, za), 'x_glass_lite')
        for d_ in (.6, 2.4, 4.2, 6.0):
            m.tube([f.p(s, d_, z_) for s, z_ in prof], .055, P, n=5, color='#4a5054')
        for s in (s0, s1):
            for d_ in (2.4, 6.0):
                q = f.p(s, d_, 0); m.box(q[0], q[1], 0, .12, .12, 2.9, P, color='#4a5054', skip='TB')
            m.beam(f.p(s, .5, 2.9), f.p(s, 6.1, 2.9), .12, .14, P, color='#4a5054')
    # entrance deck with outdoor seating and hedge edge (UG-OUT-NE / UG-OUT-SE on the plan)
    for u0, u1 in ((-14.6, 12.3),):
        q = [f.p(f.s(u0), 0, 0), f.p(f.s(u0), 10.3, 0), f.p(f.s(u1), 10.3, 0), f.p(f.s(u1), 0, 0)]
        m.poly(q, 'x_steps')
        for (x, y) in ((0, 1), (1, 2), (2, 3)):
            a_, b_ = q[x], q[y]
            m.quad((*a_[:2], -5.4), (*b_[:2], -5.4), (*b_[:2], 0), (*a_[:2], 0), P, color='#b9bdb8')
    r = random.Random(5)
    for n in (-11.5, -8.6, -5.8, 6.4, 9.6):
        for e in (59.6, 63.0):
            x, y = e + r.uniform(-.3, .3), n + r.uniform(-.2, .2)
            m.cyl(x, y, .70, .42, .04, P, n=12, color='#5a4636'); m.cyl(x, y, 0, .04, .7, P, n=6, color='#33383b', caps='')
            for a_ in (0, PI / 2, PI, 1.5 * PI):
                m.box(x + .72 * math.cos(a_), y + .72 * math.sin(a_), .40, .42, .42, .06, P, color='#9a7b58', rz=a_)
                m.box(x + .92 * math.cos(a_), y + .92 * math.sin(a_), .0, .05, .40, .85, P, color='#3b4043', rz=a_)
    for n0_, n1_ in ((-14.4, -4.2), (4.2, 12.1)):
        m.stamp(hedge(n1_ - n0_, .6, .7, seed=3), 66.3, (n0_ + n1_) / 2, .35, PI / 2)
        m.box(66.3, (n0_ + n1_) / 2, 0, .7, n1_ - n0_, .4, P, color='#4a5053', skip='B')


# ================================================================ NORTH
def facade_north():
    m = MB('ext_facade_north'); f = north(m)
    w = XE; F0, F1 = 7.98, -8.1                                            # Fox in the Field recess
    N = Q
    eW, TN = -51.0, Q['TN']                                              # cladding runs to the plan's wall end; the west half stands a metre higher (ext04)
    f.quad(0, f.s(F0), zD, T, 0, P, color=DARK); f.quad(f.s(F1), f.s(-51.7), zD, TN, 0, P, color=DARK)
    dT = dA + .16
    # ---- top band, east half
    f.panel(w, N['M1'], zA, T, dT, 'M', x0=dT)
    for a, b in ((N['M1'], N['M2']), (N['M3'], N['M4'])):
        f.louvre(a, b, zA, N['l1'], d=.55, pitch=.5)
        f.panel(a, b, N['l1'], T, dT, lip=False, gap=0)
    f.panel(N['M2'], N['M3'], zA, T, dT)
    f.panel(N['M4'], 26.0, zA, T, dT)
    f.panel(26.0, 17.6, zA, T, dB)
    # purple sign box rising above the parapet at the north stair core
    sT, XB = N['sT'], N['X6']
    f.panel(XB + .1, F0, zA, T, dB)
    f.box(f.s(N['M5']), f.s(XB), zA, sT, 1.55, P, color='#c9cdd0')
    wrap23(f, N['M5'] - .05, XB + .05, zA + .02, sT - .02, 1.6, 'em_wrap', blossoms=[(17.6, 21.5, 2.4, .75), (17.4, 24.8, 2.0, 1.3), (11.8, 27.4, 2.2, .3), (12.2, 19.2, 2.0, 1.0)])
    # ---- b..a
    f.panel(w, N['Q1'], zB, zA, dB, x0=dB)
    f.louvre(N['Q1'], N['Q2'], zB, zA)
    f.panel(N['Q2'], F0, zB, zA, dC + .06, 'M')
    # ---- c..b
    wrap23(f, w, N['R2'], zC, zB, dP, 'em_wrap', [N['R1']], x0=dP, blossoms=[(38.6, 12.5, 1.2, .8), (41.0, 9.4, 1.5, .3), (35.3, 9.5, 1.5, 1.1)])
    f.logo(53.2, 51.9, 5.5, 6.4, 11.05, 10.1, dP, r=1.0)
    f.louvre(N['R2'], N['R3'], zC, zB)
    f.panel(N['R3'], F0, zC, zB, dB)
    # ---- d..c
    f.panel(w, N['U1'], zD, zC, dB + .06, 'M', x0=dB + .06)
    f.louvre(N['U1'], N['U2'], zD, zC)
    f.panel(N['U2'], F0, zD, zC, dC, 'M')
    # ---- below d, east half: shop windows with blade groups, then the big blue-grey panel beside the doors (ext30)
    zW = -1.25
    f.panel(w, N['W1'], zW, zD, dB, x0=dB)
    f.glazing(N['W1'], 19.9, zW, zD, .02, 1.6, 'em_shop')
    for u in (45.6, 40.9, 36.2, 31.5, 26.8):
        for k in range(3):
            c = f.s(u) + k * .32
            f.box(c, c + .10, zW, zD, .42, P, color=LOUV, skip='TB')
    f.quad(f.s(w), f.s(19.9), zW - 1.0, zW, .12, 'x_clad_blue')
    f.louvre(19.9, 17.7, -3.2, zD, d=.5, pitch=.42)
    f.panel(17.7, F0, -3.2, zD, dB)
    f.quad(0, f.s(F0), LG, zD, 0, P, color='#cfcdc4')
    # LG restaurants with their terraces: glass under a flat eave
    f.glazing(48.5, 20.5, LG, -2.5, .06, 2.0, 'em_shop')
    f.box(f.s(49.0), f.s(17.2), -2.5, -2.25, 2.6, P, color='#8d8478')
    fox(m, f, F0, F1)
    # ================= west half (ext29, ext04)
    f.panel(F1, N['M8'], zA, TN, dT + .3)
    f.louvre(N['M8'], -37.2, zA, TN - .5, d=.55)
    wrap23(f, -37.2, -48.9, zA, TN - .3, 1.15, 'em_wrap', blossoms=[(-47.4, 25.6, 1.8, .7), (-38.0, 22.0, 2.7, .4), (-46.0, 18.8, 2.0, 1.3)])
    f.panel(-48.9, eW, zA, T, dB)
    f.panel(F1, -15.8, zB, zA, dC + .1, 'M'); f.louvre(-15.8, -18.2, zB, zA); f.panel(-18.2, -38.9, zB, zA, dB)
    f.louvre(-38.9, -41.0, zB, zA); f.panel(-41.0, eW, zB, zA, dB, 'M')
    f.panel(F1, -12.4, zC, zB, dB)
    wrap23(f, -12.4, -39.0, zC, zB, dP, 'em_wrap')
    f.logo(-22.0, -24.1, 6.3, 7.1, 11.5, 10.3, dP, r=1.2)
    f.panel(-39.0, eW, zC, zB, dC + .12, 'M')
    f.panel(F1, -16.9, zD, zC, dB, 'M'); f.louvre(-16.9, -20.4, zD, zC, col='#6d6a61'); f.panel(-20.4, -46.4, zD, zC, dB)
    f.louvre(-46.4, -48.3, zD, zC); f.panel(-48.3, eW, zD, zC, dB)
    f.quad(f.s(F1), f.s(-51.7), LG, zD, 0, P, color='#cfcdc4')
    f.panel(F1, -11.2, -2.4, zD, dB, 'M'); f.louvre(-11.2, -15.2, -2.4, zD, d=.5); f.panel(-15.2, -18.5, -2.4, zD, dB, 'M')
    f.panel(-39.8, eW, -2.4, zD, dB, 'M')
    f.panel(-18.5, -39.8, -2.4, -.25, dB, 'M', lip=False)                                          # balustrade wall of the UG restaurant balcony
    f.box(f.s(-18.5), f.s(-39.8), 3.05, zD, dB + .05, P, color='#cfcdc4')
    f.glazing(-18.5, -39.8, -.25, 3.05, -1.4, 2.4, 'em_shop')
    f.quad(f.s(-18.5), f.s(-39.8), -.25, 3.05, -1.55, P, color='#241f1a')
    for u in (-26.0, -33.4):
        for k in range(3):
            c = f.s(u) + k * .3
            f.box(c, c + .10, -.25, 3.05, .34, P, color='#5d5d57', skip='TB')
    f.quad(f.s(-18.5), f.s(-39.8), -.25, .75, dB - .05, 'x_glass_lite')
    f.glazing(-17.5, -40.0, LG, -2.7, .06, 2.1, 'em_shop')
    f.box(f.s(-17.2), f.s(-41.0), -2.7, -2.5, 3.0, P, color='#b9a88c')                             # awning over the terrace (ext04)
    for a in (-19.5, -24.5, -29.5, -34.5):                                                         # terrace tables and planters
        x, y, _ = f.p(f.s(a), 3.0, 0)
        for dx in (-1.1, 1.1):
            m.cyl(x + dx, y, LG + .7, .4, .04, P, n=10, color='#6b4a34'); m.cyl(x + dx, y, LG, .04, .7, P, n=6, color='#33383b', caps='')
        m.stamp(hedge(3.6, .5, .6, seed=int(-a)), x, y + 1.6, LG + .35)
        m.box(x, y + 1.6, LG, 3.6, .55, .4, P, color='#7c3a34', skip='B')
    return m


def fox(m, f, F0, F1):
    """Fox in the Field curtain wall over the north doors: dark head, point-fixed glazing, checker of teal panels, glass canopy."""
    a, b = f.s(F0), f.s(F1)
    f.box(a, b, 23.45, T - .35, .02, P, back=-.6, color='#4a5055')
    f.quad(a, b, 20.0, 23.45, -.25, 'x_glass')
    f.box(a + 1.6, b - 1.8, 21.9, 22.45, .02, 'em_sign', back=-.02)                                # neutral lit sign band
    f.quad(a, b, 9.9, 20.0, -.25, 'x_glass')
    f.quad(a, b, 9.0, T - .4, -1.6, P, color='#20272a')
    cols, rows, zf = 10, 8, 23.45
    cw, rh = (b - a) / cols, (zf - 9.9) / rows
    for i in range(cols + 1):
        f.box(a + i * cw - .03, a + i * cw + .03, 9.9, zf, -.12, P, back=-.25, color='#7f8c8e', skip='TB')
    for j in range(1, rows):
        f.box(a, b, 9.9 + j * rh - .02, 9.9 + j * rh + .02, -.18, P, back=-.25, color='#5d686a', skip='LR')
    for j in range(1, 6):                                                                          # the checker seen in ext04
        for i in range(cols):
            if (i + j) % 2 == 0 and not (j == 1 and i > 3):
                f.quad(a + i * cw + .12, a + (i + 1) * cw - .12, 9.9 + j * rh + .06, 9.9 + (j + 1) * rh - .06, -.235, P, color='#a5cdc3')
    f.box(a, b, 8.9, 9.9, .10, P, back=-.6, color='#474d51')
    f.glazing(F0, F1, 4.3, 8.9, -.25, 1.6, 'x_glass_lite')
    f.box(a, b, 3.35, 4.3, .10, P, back=-.6, color='#3a4044')
    f.glazing(F0, F1, LG, 3.35, -.25, 1.6, 'em_shop', rails=(-2.6,))
    f.box(a, b, -2.75, -2.25, -.05, P, back=-.4, color='#2b3033')
    for s in (a, b):                                                                               # clad returns of the recess
        q = f.p(s, 0, 0); r = f.p(s, -1.6, 0)
        o = [(q[0], q[1], LG), (r[0], r[1], LG), (r[0], r[1], T), (q[0], q[1], T)]
        m.quad(*(o[::-1] if s == a else o), P, color='#8b9198')
    fin_canopy(m, F0 - .1, F1 + .1, lambda e: YN, 6.3, 4.2, +1, 11, (0, 2, 3, 5, 7, 8, 10))


def fin_canopy(m, e0, e1, n0, length, z, sgn, fins, lit, depth=.62):
    """Glass canopy on dark steel fins that run north-south. n0(e) = wall line, sgn = +1 outwards north, -1 outwards south.
    z = top of the fins."""
    e0, e1 = min(e0, e1), max(e0, e1)
    c = '#33393d'
    for i in range(fins):
        e = e0 + .12 + (e1 - e0 - .24) * i / (fins - 1)
        y0, y1 = n0(e), n0(e) + sgn * length
        V = []
        for x in (e - .11, e + .11):
            V += [(x, y0, z - depth - .10), (x, y1, z - depth * .80), (x, y1, z), (x, y0, z)]
        F = [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3)]
        F = [fc[::-1] for fc in F] if sgn > 0 else F
        m.add(V, F, P, color=c)
        if i in lit:
            zz = lambda t: z - depth - .10 + (depth * .20 + .10) * t - .012
            q = [(x, y0 + (y1 - y0) * t, zz(t)) for t, x in ((.04, e - .035), (.04, e + .035), (.93, e + .035), (.93, e - .035))]
            m.quad(*(q if sgn > 0 else q[::-1]), 'em_canopy')
    k = 5
    g = lambda e, t: (e, n0(e) + sgn * (length + .45) * t, z + .14)
    q = [g(e0 - .35, 0), g(e1 + .35, 0), g(e1 + .35, 1), g(e0 - .35, 1)]
    m.quad(*(q if sgn > 0 else q[::-1]), 'x_glass_lite')
    for i in range(k + 1):                                                                         # glass joints and spider fixings
        t = i / k
        m.beam(g(e0 - .35, t), g(e1 + .35, t), .035, .03, P, color='#8f989b', skip_ends=True)
    for i in range(fins):
        e = e0 + .12 + (e1 - e0 - .24) * i / (fins - 1)
        for t in (.12, .5, .94):
            x, y, zz = g(e, t); m.box(x, y, z, .16, .16, .13, P, color='#a4abad', skip='B')


# ================================================================ SOUTH ENTRANCE
def step_line(d):
    """Plan line parallel to the facade, d metres further south along n."""
    return lambda e: sline(e) - d


E0, E1, TOP = -9.1, 8.8, 8.0          # as built: the photos put the stair about 1.7 m closer than the plan draws it


def entrance_south():
    m = MB('ext_entrance_south'); f = south(m)
    z0 = 0.0
    # portal: head beam, soffit, reveals, glass wall on the plan line n = -39.33, transom with the welcome strip
    a, b = f.s(-8.9), f.s(8.9)
    f.box(a, b, 7.55, zC + .32, .46, P, back=-.8, color='#30363a')
    gl = wall(m, (-8.09, -39.33), (7.74, -39.33))
    gl.glazing(0, gl.len, 4.15, 8.0, 0, 1.6, 'em_shop', frame=.035, dep=.05)
    gl.box(0, gl.len, 3.5, 4.15, .30, P, back=-.25, color='#2b3033')
    gl.glazing(0, gl.len, 0, 3.5, 0, 2.6, 'em_shop', frame=.05, dep=.08)
    gl.box(1.6, 7.0, 3.58, 4.07, .33, 'em_wrap', back=.2)
    gl.words('WELCOME TO NEXUS SHANTINIKETAN', 2.0, 4.5, 3.72, .345)
    gl.words('EXIT', 11.6, .62, 3.72, .32)
    for x in (4.1, 6.3, 9.2, 11.4):                                                                # door portals
        gl.box(x - .75, x - .66, 0, 2.45, .10, P, back=-.1, color='#8f979a'); gl.box(x + .66, x + .75, 0, 2.45, .10, P, back=-.1, color='#8f979a')
        gl.box(x - .75, x + .75, 2.36, 2.45, .10, P, back=-.1, color='#8f979a')
    q, tri = tess([ccw([(-8.09, -39.33), (7.74, -39.33), (7.74, sline(7.74)), (-8.09, sline(-8.09))])])
    m.add([(x, y, 8.0) for x, y in q], [t[::-1] for t in tri], P, color='#3a3f42')
    r = wall(m, (7.74, -39.33), (7.74, sline(7.74))); r2 = Face(m, (7.74, sline(7.74)), (7.74, -39.33))
    r2.quad(0, r2.len, 0, 8.0, 0, 'x_clad_taupe') if r2.n[0] < 0 else r.quad(0, r.len, 0, 8.0, 0, 'x_clad_taupe')
    r3 = Face(m, (-8.09, -39.33), (-8.09, sline(-8.09))); r4 = Face(m, (-8.09, sline(-8.09)), (-8.09, -39.33))
    (r3 if r3.n[0] > 0 else r4).quad(0, r3.len, 0, 8.0, 0, 'x_clad_taupe')
    for u0, u1 in ((-9.2, -7.95), (7.95, 9.25)):                                                   # dark piers
        f.box(f.s(u0), f.s(u1), 0, zD - .05, .16, P, color='#343a3e', back=-.4, skip='TB')
    # canopy exactly on the dashed outline of the First Floor plan
    fin_canopy(m, -8.8, 8.8, sline, 6.12, 9.12, -1, 13, (0, 1, 3, 4, 6, 8, 9, 11, 12), depth=.66)
    # paved platform and drop-off
    top, bot = TOP, 15.2
    q = [(-9.4, sline(-9.4) + .02), (-9.4, sline(-9.4) - top), (9.4, sline(9.4) - top), (9.4, sline(9.4) + .02)]
    m.quad(*[(x, y, z0 + .004) for x, y in q], 'x_steps')
    m.quad((-8.09, -39.33, .004), (-8.09, sline(-8.09), .004), (7.74, sline(7.74), .004), (7.74, -39.33, .004), 'x_steps')
    for d in (5.9, 6.6, 7.3):                                                                      # pale bands in the paving
        m.quad(*[(x, sline(x) - y, .012) for x, y in ((-9.4, d + .26), (9.4, d + .26), (9.4, d), (-9.4, d))], P, color='#a9aaa7')
    # steps: 6 risers, landing, 6 risers (plan lines; 1.92 m in total)
    rise, z = .16, 0.0
    first = [top + .42 * i for i in range(6)]; second = [12.9 + .45 * i for i in range(6)]
    lines = first + second
    rr = 0
    for i, d in enumerate(lines):
        nx = lines[i + 1] if i + 1 < len(lines) else d + .02
        A = lambda e, y, zz: (e, sline(e) - y, zz)
        m.quad(A(E0, d, z - rise), A(E1, d, z - rise), A(E1, d, z), A(E0, d, z), 'x_steps')
        z -= rise
        m.quad(A(E0, nx, z), A(E1, nx, z), A(E1, d, z), A(E0, d, z), 'x_steps')
        if nx - d > 1:
            for k in (.45, 1.1, 1.75):
                m.quad(A(E0, d + k + .22, z + .004), A(E1, d + k + .22, z + .004), A(E1, d + k, z + .004), A(E0, d + k, z + .004), P, color='#a9aaa7')
        fr = Face(m, (E0, sline(E0) - d), (E1, sline(E1) - d))                                     # amber lights in the risers
        for j in range(6):
            s = 1.0 + (j + (rr % 3) / 3) * 2.95
            if s < fr.len - .4:
                fr.box(s - .10, s + .10, z + .025, z + rise - .02, .012, P, color='#1f2426'); fr.box(s - .068, s + .068, z + .045, z + rise - .04, .02, 'em_step')
        rr += 1
    H = -z
    # side walls: follow the flights, pale render with granite coping and a rail inside
    prof = [(top - .9, .62), (top + .1, .62), (top + 2.4, .62 - .96), (12.8, .62 - .96), (15.2, .62 - 1.92), (15.9, .62 - 1.92)]
    for sg, e in ((-1, E0), (1, E1)):
        for i in range(len(prof) - 1):
            (d0, h0), (d1, h1) = prof[i], prof[i + 1]
            X = [e, e + sg * .5]
            pt = lambda x, d, zz: (x, sline(x) - d, zz)
            for x, out in ((X[0], -sg), (X[1], sg)):
                o = [pt(x, d0, -H - .6), pt(x, d1, -H - .6), pt(x, d1, h1), pt(x, d0, h0)]
                m.quad(*(o if out < 0 else o[::-1]), P, color='#d3d6cf')
            o = [pt(X[0] - sg * .05, d0, h0 + .06), pt(X[0] - sg * .05, d1, h1 + .06), pt(X[1] + sg * .05, d1, h1 + .06), pt(X[1] + sg * .05, d0, h0 + .06)]
            m.quad(*(o if sg > 0 else o[::-1]), P, color='#8f908d')
            o = [pt(X[0] - sg * .05, d0, h0), pt(X[0] - sg * .05, d1, h1), pt(X[0] - sg * .05, d1, h1 + .06), pt(X[0] - sg * .05, d0, h0 + .06)]
            m.quad(*(o if sg > 0 else o[::-1]), P, color='#8f908d')
        x = e; o = [(x, sline(x) - 15.9, -H - .6), (x + sg * .5, sline(x + sg * .5) - 15.9, -H - .6), (x + sg * .5, sline(x + sg * .5) - 15.9, .62 - 1.92), (x, sline(x) - 15.9, .62 - 1.92)]
        m.quad(*(o if sg > 0 else o[::-1]), P, color='#d3d6cf')
        m.tube([(e - sg * .13, sline(e) - d, h + .22) for d, h in prof[1:]], .03, P, n=6, color='#8f979a')
    # lit bollards along the top edge, planters and clipped shrubs as in ext01 and ext25
    for e in (-6.6, -3.2, .2, 3.6, 6.9):
        y = sline(e) - 7.5
        m.box(e, y, 0, .17, .17, .82, P, color='#4a5054', skip='B'); m.box(e, y, .82, .16, .16, .18, 'em_step'); m.box(e, y, 1.0, .2, .2, .04, P, color='#4a5054')
    for e, d, w in ((-7.6, 11.3, 2.0), (0, 11.6, 1.7)):
        zz = -.96
        m.box(e, sline(e) - d, zz, w, .75, .62, P, color='#2b3033', rz=math.atan(S1), skip='B')
        m.stamp(hedge(w - .1, .7, .8, seed=int(w * 10)), e, sline(e) - d, zz + .55, math.atan(S1))
    m.stamp(K.shrub(4, .62), 0, sline(0) - 11.6, -.1)
    for i, e in enumerate((-8.0, -6.9, 6.6, 7.4)):
        m.stamp(palm_pot(i), e, sline(e) - (2.2 if e > 0 else 2.6), 0)
    for sg in (-1, 1):                                                                              # sloping planting beds beside the steps
        for k, (dx, d, r) in enumerate(((1.8, 10.4, .9), (3.3, 9.9, 1.05), (5.0, 10.5, .95), (6.9, 9.9, 1.1), (2.4, 12.6, .75), (4.4, 12.9, .85), (6.6, 12.7, .9))):
            e = sg * (8.9 + dx); m.stamp(K.shrub(k, r), e, sline(e) - d, -.3 if d < 12 else -1.1)
        for k in range(9):
            e = sg * (9.3 + k * .95); m.stamp(palm_tuft(k), e, sline(e) - 14.0 - (k % 3) * .3, -1.55)
    flatten(m)
    return m


def palm_tuft(seed):
    """Low broad-leaved planting."""
    from lib.kit_interior import cards
    m = MB('tuft'); r = random.Random(seed); S = []
    for i in range(7):
        a = i * 2 * PI / 7 + r.uniform(-.3, .3)
        S.append((0, 0, 0, .75, 1.35, a, -r.uniform(.3, .9)))
    cards(m, 'leaves_palm', 0, 0, 0, S, up=.6)
    return m


def palm_pot(seed):
    m = MB('pot'); m.cyl(0, 0, 0, .28, .5, P, n=10, r2=.34, color='#2b3033', caps='T')
    t = palm_tuft(seed + 20); m.stamp(t, 0, 0, .45, scale=1.25)
    return m


# ================================================================ CAR PARK AND DRUM
ROWS = [(-3.9 + 3.12 * k, -2.35 + 3.12 * k) for k in range(9)]             # nine decks, measured on ext13 and counted on ext37
CPT = 26.05


def carpark():
    m = MB('ext_carpark')
    A, B, C, D = (-55.21, 47.6), (-75.43, 51.78), (-85.5, 3.21), (-80.35, 2.39)
    w = Face(m, B, C)
    L = w.len
    bays = [(1.2 + i * (L - 1.2) / 5, 1.2 + (i + 1) * (L - 1.2) / 5 - 1.4) for i in range(5)]
    w.finwall(0, L, LG, CPT, ROWS, bays, .62, col='#a9aeb0', fin='#bcc1c2', depth=.16)
    f = Face(m, A, B)
    f.finwall(0, f.len, LG, CPT, ROWS, [(1.0, 6.0), (13.0, 19.6)], .62, col='#83888a', fin='#9a9fa0', depth=.16)
    g = Face(m, (-51.0, YN), A)                                            # stair and lift strip between mall and car park (ext29)
    g.finwall(0, g.len, LG, CPT, ROWS[1:], [(.6, 2.4)], .5, depth=.2, col='#6f7475', fin='#8a8f90')
    h = Face(m, C, D); h.finwall(0, h.len, LG, CPT, ROWS, [(.5, 4.8)], .5, col='#7d8385', fin='#8f9597', depth=.12)
    k = Face(m, D, (-79.6, .3)); k.finwall(0, k.len, LG, CPT, ROWS, [(.2, 1.9)], .5, col='#7d8385', fin='#8f9597', depth=.12)
    # four staggered wraps on the west face (ext08, ext73): n ranges along the skewed wall
    s = lambda n: (51.78 - n) / (51.78 - 3.21) * L
    for n1, n0, z0, z1, logo in ((39.2, 30.6, 1.9, 13.0, 0), (30.9, 23.0, 15.3, 26.2, 1), (22.4, 14.1, .4, 11.8, 1), (14.5, 7.7, 13.8, 25.7, 0)):
        old(w).wrap(s(n1), s(n0), z0, z1, .62, 'em_wrap', blossoms=[] if logo else [(s(n1) + 1.6, z0 + 1.9, 2.1, .8), (s(n0) - 1.2, z1 - 1.6, 1.9, .3)])
        if logo:
            c = s(n1); W = s(n0) - s(n1)
            old(w).logo(c + W * .16, c + W * .27, W * .58, W * .66, (z0 + z1) / 2 + .2, (z0 + z1) / 2 - .8, .62, r=.8)
    # parapet ring and roof turf edge are on ext_roof
    return flatten(m)


def drum():
    m = MB('ext_drum')
    cx, cy, r = -77.19, -9.85, 10.62
    a0, a1 = math.radians(98), math.radians(326)
    base, top = LG + .4, CPT
    piers = [math.radians(x) for x in (108, 154, 200, 246, 292, 322)]
    half = math.radians(5.2)
    n = 84
    ang = np.linspace(a0, a1, n + 1)
    solid = lambda t: any(abs(t - p) < half for p in piers)
    pt = lambda t, rr, z: (cx + rr * math.cos(t), cy + rr * math.sin(t), z)
    pale, dark = '#c0c5c7', '#1b1f21'
    zs = [base] + [z for a in ROWS for z in a] + [top]
    zs[1] = max(zs[1], base + .5)
    for i in range(n):
        t0, t1 = ang[i], ang[i + 1]
        if solid((t0 + t1) / 2):
            m.quad(pt(t0, r, base), pt(t1, r, base), pt(t1, r, top), pt(t0, r, top), P, color=pale)
            continue
        for lo, hi in zip(zs[0::2], zs[1::2]):
            m.quad(pt(t0, r, lo), pt(t1, r, lo), pt(t1, r, hi), pt(t0, r, hi), P, color=pale)
        for lo, hi in zip(zs[1:-1:2], zs[2:-1:2]):
            m.quad(pt(t0, r, lo), pt(t1, r, lo), pt(t1, r - 1.1, lo), pt(t0, r - 1.1, lo), P, color='#83898c')
            m.quad(pt(t0, r - 1.1, hi), pt(t1, r - 1.1, hi), pt(t1, r, hi), pt(t0, r, hi), P, color='#4a4f52')
            m.quad(pt(t0, r - 1.1, lo), pt(t1, r - 1.1, lo), pt(t1, r - 1.1, hi), pt(t0, r - 1.1, hi), P, color=dark)
    k = int((a1 - a0) * r / .52)
    for i in range(k):
        t = a0 + (i + .5) * (a1 - a0) / k
        c = pt(t, r + .08, 0)
        m.box(c[0], c[1], base - .3, .16, .07, top + .3 - base, P, rz=t, skip='WB', color='#c9cdcf')
    # guard rail on top (ext37)
    for z in (top + .75, top + 1.2):
        m.tube([pt(t, r - .15, z) for t in np.linspace(a0, a1, 40)], .035, P, n=4, color='#8f979a', caps=False)
    for t in np.linspace(a0, a1, 26):
        c = pt(t, r - .15, 0); m.box(c[0], c[1], top - .1, .06, .06, 1.35, P, color='#8f979a', skip='TB')
    # neutral sign letters as blank lit bars, where tenants hang theirs
    for z, t, w in ((22.9, 225, 5.5), (19.8, 216, 6.5), (16.7, 262, 5.0), (13.6, 214, 5.5)):
        t = math.radians(t); da = w / r / 2
        q = np.linspace(t - da, t + da, 7)
        for u, v in zip(q[:-1], q[1:]):
            m.quad(pt(u, r + .24, z), pt(v, r + .24, z), pt(v, r + .24, z + .42), pt(u, r + .24, z + .42), 'em_sign')
    # straight fin strip and the tenant sign tower on the west gable of the main box (ext10, ext13, ext37)
    s = Face(m, (-69.9, -17.75), (XW - .2, -18.1)); s.finwall(0, s.len, base, T, [], [], .42, depth=.36)
    f = Face(m, (XW, -18.0), SW)
    f.quad(0, f.len, zD, T, 0, P, color=DARK)
    boards = ('#22262b', '#5a4237', '#a92a2f', '#1d2f63')
    z1 = T - .1
    for i, c in enumerate(boards):
        z0 = z1 - 4.62
        f.box(.25, f.len + .35, z0 + .06, z1 - .06, .62, P, color=c)
        f.box(1.6, f.len - 1.4, (z0 + z1) / 2 - .5, (z0 + z1) / 2 + .55, .64, 'em_sign', back=.6)
        z1 = z0
    f.finwall(0, f.len, zD, z1, [], [], .36, col='#6d7376', fin='#9aa0a3', depth=.4)
    return flatten(m)


# ================================================================ ROOF
def roof():
    m = MB('ext_roof')
    cp = [(-75.43, 51.78), (-85.5, 3.21), (-80.35, 2.39), (-79.6, .3)] + arc_pts(-77.19, -9.85, 10.55, math.radians(98), math.radians(326), 30) + [(XW, -16.4), (XW, -5.0)]
    main = [SW, SE, NE, (-51.7, YN)]
    outline = [SW, SE, NE, (-55.21, YN)] + cp[:-1]
    hole = [(-8.9, -24.2), (8.8, -24.2), (8.8, 26.3), (-8.9, 26.3)]
    m.prism(outline, RF - .4, RF, 'x_roof', caps='T', sides=False, holes=[hole])
    # parapet: inner face and coping on the mall edges, thin wall round the car park deck
    f = [south(m), east(m), north(m)]
    ring = lambda a, b, h, c='#b9bdbd', t=.38: Face(m, a, b).box(0, math.dist(a, b), h, h + .10, dA, P, back=-t, color=c)
    for a, b, t in ((SW, SE, T), (SE, NE, T), (NE, (8.0, YN), T), ((8.0, YN), (-8.1, YN), T - .35), ((-8.1, YN), (-51.7, YN), Q['TN'])):
        ring(a, b, t)
        w = Face(m, b, a); w.quad(0, w.len, RF, t, .38, P, color='#c9c9c3')
    for a, b in zip([(-51.7, YN)] + cp[:-2], cp[:-1]):
        w = Face(m, b, a); w.quad(0, w.len, RF, CPT, .02, P, color='#c9c9c3')
        Face(m, a, b).box(0, math.dist(a, b), CPT, CPT + .06, .02, P, back=-.22, color='#b9bdbd')
    blk = lambda e0, e1, n0, n1, z0, z1, c='#d9d8d2': m.box((e0 + e1) / 2, (n0 + n1) / 2, z0, e1 - e0, n1 - n0, z1 - z0, P, color=c, skip='B')
    # raised sheds: entertainment hall west of the atrium, stair and lift heads (plan RF + heights from the photos)
    hall = [(-41.6, 5.0), (-9.4, 5.0), (-9.4, 41.0), (-18.0, 41.0), (-18.0, 46.8), (-41.6, 46.8)]
    m.prism(hall, RF, 28.3, 'x_roof', side=P, caps='T', color='#d6d1c5')
    for a, b in zip(hall, hall[1:] + hall[:1]):
        Face(m, a, b).box(0, math.dist(a, b), 28.0, 28.45, .18, P, back=-.1, color='#c2bdb1')
    blk(-50.7, -41.6, -6.9, 6.5, RF, 33.6, '#e2e1dc')                                              # main lift and stair tower
    blk(-49.6, -43.2, -5.8, 1.0, 33.6, 34.3, '#d2d1cb')
    for z, a, b in ((30.6, -4.6, -3.0), (30.6, -.2, 1.4), (30.6, 3.2, 4.4)):
        m.box(-50.72, (a + b) / 2, z, .06, b - a, 1.1, P, color='#23292c')
    for x in (-48.4, -46.0):
        m.box(x, -6.92, 32.0, 1.2, .06, 1.0, P, color='#23292c')
    for i in range(4):
        m.stamp(K.condenser(1.4), -48.6 + i * 1.7, 3.6, 33.6)
    blk(-55.9, -44.9, 38.6, 46.4, RF, 35.2, '#e2e1dc'); blk(-62.5, -55.9, 41.5, 47.6, RF, 30.9, '#dcdbd6')
    blk(-26.5, -15.6, -28.0, -22.9, RF, 29.6, '#e2e1dc'); blk(-26.5, -16.2, -35.4, -28.0, RF, 27.2, '#d5d4ce')
    ladder(m, -21.0, -28.05, RF, 29.6)
    blk(16.0, 25.9, -44.0, -38.7, RF, 28.7, '#e2e1dc'); ladder(m, 25.95, -41.0, RF, 28.7, 1)
    se = [(15.75, sline(15.75) + .02), (26.0, sline(26.0) + .02), (26.0, -43.9), (15.75, -43.9)]
    m.prism(se, RF, 28.9, P, side='x_clad_blue', caps='T', color='#cfcfc9')
    blk(8.2, 17.5, 41.7, YN - .1, RF, 28.2, '#e2e1dc'); blk(-17.8, -8.3, 41.7, YN - .2, RF, 27.2, '#e2e1dc')
    for x, y, w, d in ((19.4, 44.6, 10.0, 4.4),):                                                   # panel tanks above the north stair
        m.stamp(K.water_tank(w, d, 3.3, .7), x - 2.4, y, 28.4); m.box(20.2, y, RF, 3.6, d, 3.8, P, color='#d5d4ce', skip='B')
    # slatted service strip along the east edge and the low roof over the stair blocks
    m.box(52.0, -1.0, RF, 2.6, 80.0, .55, P, color='#3b4144', skip='B')
    for i in range(133):
        m.box(52.0, -40.7 + i * .6, RF + .55, 2.6, .16, .07, P, color='#8f979a', skip='B')
    m.box(50.55, -1.0, RF, .22, 92.0, .75, P, color='#cfcfc9', skip='B'); m.box(53.45, -1.0, RF, .22, 86.0, .75, P, color='#cfcfc9', skip='B')
    # plant: package units and the bright blue ducts that dominate every aerial
    blue = '#4fa9c9'
    runs = [[(13, 4, .9), (30, 4, .9), (30, 9, .9)], [(15, 9.5, 1.0), (27, 9.5, 1.0)], [(12.5, 15, .9), (33, 15, .9)], [(33, 15, .9), (33, 25, .9), (24, 25, .9)], [(14, 21, .8), (22, 21, .8), (22, 31, .8)],
            [(37, 2, .9), (37, 13, .9)], [(18, 34, .8), (35, 34, .8)], [(12.5, -2, .8), (12.5, 8, .8)], [(-15.5, -30.0, .8), (-9.0, -30.0, .8), (-9.0, -27.2, .8)], [(-22, -33, 3.0), (-12, -33, 1.0)], [(4, -29.5, .8), (15, -29.5, .8)]]
    for r in runs:
        K.blue_duct(m, [(x, y, RF + h) for x, y, h in r], 1.0, .8, blue)
    rnd = random.Random(8)
    for x, y, rz in ((11.5, 11, 0), (17, 17.8, .0), (20, 6.8, 0), (26, 19, 1.57), (30, 29, 0), (35.5, 20, 1.57), (39.5, 7, 1.57), (24, 37.5, 0), (13, -9, 1.57), (34, 8.5, 0), (-13, -34.2, .0), (5.5, -33.5, 0), (-3.5, -31.5, 0), (11, -20, 1.57)):
        c = rnd.choice(('#dcdbd4', '#cfcabd', '#d5d8d8'))
        w = rnd.uniform(2.4, 3.8)
        m.box(x, y, RF + .15, w, 1.7, 1.5, P, color=c, rz=rz); m.cyl(x, y, RF + 1.65, .55, .18, P, n=12, color='#33383b')
    for i in range(7):                                                                              # condensers against the atrium wall (ext06)
        m.stamp(K.condenser(1.0), -10.3, -20.5 + i * 3.1, RF, 1.57)
    for i in range(4):
        m.stamp(K.condenser(1.0), -6.0 + i * 3.6, -25.4, RF)
    # solar arrays on the multiplex roof (ext21), rows tilted south
    for (e0, e1, n0, n1) in ((28.5, 49.0, -44.5, -25.0), (15.0, 49.0, -23.5, -12.5), (40.5, 49.0, -10.0, 38.0)):
        y = n0 + 1.2
        while y < n1:
            if y > sline(e0) + 3:
                solar(m, max(e0, 27.5 if y < -37 else e0), e1, y)
            y += 2.55
    # terrace: artificial turf on the west, pool deck behind the south wall
    turf = [(-66.5, -26.6), (-35.2, -32.4), (-35.2, 3.2), (-41.3, 3.2), (-41.3, -7.4), (-51.2, -7.4), (-51.2, .4), (-66.5, -5.6)]
    turf2 = [(-83.8, 4.6), (-54.0, 7.8), (-48.5, 34.5), (-57.0, 36.5), (-57.0, 48.0 - 1.4), (-74.3, 50.0)]
    for t in (turf, turf2):
        m.prism(t, RF, RF + .05, 'turf', caps='T', side=P)
    m.prism([(-34.6, -33.0), (-26.7, -34.7), (-26.7, -22.8), (-12.0, -22.8), (-12.0, 3.8), (-34.6, 3.8)], RF, RF + .45, P, caps='T', color='#9c7f63')
    for pts in (AREA['RF-POOL']['polygon'], AREA['RF-POOL-KIDS']['polygon']):
        q = ccw(pts); m.prism(q, RF + .45, RF + .52, 'water', caps='T', sides=False)
        for a, b in zip(q, q[1:] + q[:1]):
            Face(m, a, b).box(0, math.dist(a, b), RF + .45, RF + .60, .30, P, back=0, color='#d9d6cc')
    for i in range(6):
        x, y = -30.2, -20 + i * 3.6
        m.box(x, y, RF + .45, 1.9, .65, .35, P, color='#e9e6de'); m.box(x - .75, y, RF + .8, .4, .65, .25, P, color='#e9e6de')
    for i in range(3):
        m.stamp(K.cafe_umbrella(), -30.4, -18 + i * 7.2, RF + .45)
    # terrace garden over Fox in the Field
    m.prism([(-7.0, 28.0), (6.8, 28.0), (6.8, 41.0), (-7.0, 41.0)], RF, RF + .12, 'turf', caps='T', side=P)
    for x in (-3.8, 3.8):
        for y in (31, 36):
            m.box(x, y, RF, .14, .14, 3.0, P, color='#8a6a45', skip='TB')
    m.box(0, 33.5, RF + 3.0, 9.4, 7.0, .16, P, color='#a98a5e')
    return flatten(m)


def ladder(m, x, y, z0, z1, ax=0):
    for s in (-.22, .22):
        m.box(x + (0 if ax else s), y + (s if ax else 0), z0, .05, .05, z1 - z0 + 1, P, color='#5d6467', skip='B')
    for i in range(int((z1 - z0) / .35)):
        m.box(x, y, z0 + .3 + i * .35, .05 if ax else .44, .44 if ax else .05, .04, P, color='#5d6467')


def solar(m, e0, e1, y, tilt=.17):
    """One continuous row two modules deep; the module grid comes from the texture (1.1 x 2.0 m tiles)."""
    d, z = 2.0, RF + .55
    n = max(1, round((e1 - e0) / 1.1)); e1 = e0 + n * 1.1
    dy, dz = d * math.cos(tilt), d * math.sin(tilt)
    m.add([(e0, y, z), (e1, y, z), (e1, y + dy, z + dz), (e0, y + dy, z + dz)], [(0, 1, 2, 3)], 'solar', uvs=[(0, 0), (n, 0), (n, 1), (0, 1)])
    m.quad((e1, y, z - .04), (e0, y, z - .04), (e0, y + dy, z + dz - .04), (e1, y + dy, z + dz - .04), P, color='#8f979a')
    for i in range(0, n + 1, 5):
        m.box(e0 + min(i, n - .1) * 1.1, y + dy - .1, RF, .06, .06, .85, P, color='#8f979a', skip='TB')
        m.box(e0 + min(i, n - .1) * 1.1, y + .1, RF, .06, .06, .52, P, color='#8f979a', skip='TB')


# ================================================================ SKYLIGHT
def skylight():
    """The long raised atrium roof: beige side walls, one shallow slope falling east (ext06: 1.1 m across), translucent ribbed sheets."""
    m = MB('ext_skylight')
    e0, e1, n0, n1 = -9.15, 9.0, -24.45, 26.5
    zw, ze = 29.95, 28.9
    c = '#cfc8b8'
    V = {(x, y): z for x, z in ((e0, zw), (e1, ze)) for y in (n0, n1)}
    ring = [(e0, n0), (e1, n0), (e1, n1), (e0, n1)]
    for a, b in zip(ring, ring[1:] + ring[:1]):
        m.quad((*a, RF), (*b, RF), (*b, V[b]), (*a, V[a]), P, color=c)
        g = Face(m, a, b); n = int(g.len / 1.2)
        for i in range(n + 1):                                                                      # vertical ribs of the metal cladding
            s = g.len * i / n; q = g.p(s, 0, 0); h = V[a] + (V[b] - V[a]) * i / n
            g.box(s - .05, s + .05, RF, h - .1, .08, P, color='#b9b1a0', skip='TB')
    o = .45
    q = [(e0 - o, n0 - o, zw + .06), (e1 + o, n0 - o, ze + .06), (e1 + o, n1 + o, ze + .06), (e0 - o, n1 + o, zw + .06)]
    L, W = n1 - n0 + 2 * o, e1 - e0 + 2 * o
    m.add(q, [(0, 1, 2, 3)], 'x_skysheet', uvs=[(0, 0), (0, W / 5.4), (L / 5.4, W / 5.4), (L / 5.4, 0)])
    m.add([(x, y, z - .10) for x, y, z in q], [(3, 2, 1, 0)], 'x_skysheet', uvs=[(L / 5.4, 0), (L / 5.4, W / 5.4), (0, W / 5.4), (0, 0)])
    for a, b in zip(q, q[1:] + q[:1]):
        m.beam(a, b, .16, .30, P, color='#a89f8d')
    k = 18                                                                                          # rafters show as dark lines on top
    for i in range(k + 1):
        y = n0 + (n1 - n0) * i / k
        m.beam((e0 - o, y, zw + .11), (e1 + o, y, ze + .11), .10, .08, P, color='#8d8473', skip_ends=True)
    xm = (e0 + e1) / 2; m.beam((xm, n0 - o, (zw + ze) / 2 + .12), (xm, n1 + o, (zw + ze) / 2 + .12), .30, .10, P, color='#5b5548')
    return flatten(m)


# ================================================================ NORTH-EAST PLANT
def plant_ne():
    m = MB('ext_plant_ne')
    cx, cy, r, top, base = 43.9, 61.7, 11.2, 3.6, -2.3     # circle fitted to the rim in ext04 (tools/ring.py)
    # concrete drum of the basement ramp with the black louvred screen on top, frame and struts inside (ext04, ext34, ext35)
    m.lathe([(r - .25, LG - .3), (r - .25, base)], P, n=56, x=cx, y=cy, color='#cfccc0', smooth=False)
    m.lathe([(r - .25, base), (r - 1.0, base)], P, n=56, x=cx, y=cy, color='#cfccc0', smooth=False)
    m.cyl(cx, cy, base - .25, r - 1.0, .02, P, n=48, color='#8b8d8a', caps='T')
    n, rows = 28, 19
    for i in range(n):
        a, b = 2 * PI * i / n, 2 * PI * (i + 1) / n
        p, q = np.array([math.cos(a), math.sin(a)]), np.array([math.cos(b), math.sin(b)])
        c = np.array([cx, cy])
        dz = (top - base) / rows
        for j in range(rows):
            z = base + j * dz
            o = [(*(c + p * r), z), (*(c + q * r), z), (*(c + q * (r - .12)), z + dz * .86), (*(c + p * (r - .12)), z + dz * .86)]
            m.quad(*o, P, color='#262b2e'); m.quad(*o[::-1], P, color='#1c2022')
        k = c + p * (r - .30)
        m.box(k[0], k[1], base, .13, .13, top - base + .15, P, rz=a, skip='B', color='#c3cbce')
        if i % 2 == 0:
            m.beam((*k, top - .4), (*(c + p * (r - 1.8)), base), .09, .09, P, color='#c3cbce', skip_ends=True)
        for z in (base + .2, (base + top) / 2, top + .08):
            m.beam((*(c + p * (r - .24)), z), (*(c + q * (r - .24)), z), .09, .09, P, color='#c9b9a4' if z > top else '#c3cbce', skip_ends=True)
    ct = K.cooling_tower(4.0, 3.4)
    for x, y, rz in ((-4.6, -2.9, .35), (-3.1, 1.3, .35), (3.2, -1.7, .35), (4.7, 2.4, .35)):
        m.stamp(ct, cx + x, cy + y, base - .25, rz)
    g = '#1f9a78'
    for path in ([(-1.0, -6, .4), (.2, -2.4, 2.4), (1.2, 1.2, 2.4), (2.0, 5.4, 2.4), (2.0, 5.4, .3)], [(-.6, -4.5, 1.3), (.6, -.9, 1.3), (1.8, 2.8, 1.3)], [(-2.2, .2, 1.8), (.4, -.8, 1.8), (2.2, -1.4, 1.8)]):
        K.pipe(m, [(cx + x, cy + y, base + z) for x, y, z in path], .22, g)
    # flat-roofed ramp house beside it (ext04) and the fenced transformer yard (ext35, ext36)
    rh = [(34.0, 53.0), (38.2, 55.4), (35.6, 68.8), (28.2, 68.8), (28.2, 53.0)]
    m.prism(rh, LG, -1.9, P, caps='T', color='#c9c5b8', side=P)
    for a, b in zip(rh, rh[1:] + rh[:1]):
        Face(m, *((a, b) if (b[0] - a[0]) * (cy - a[1]) - (b[1] - a[1]) * (30 - a[0]) > 0 else (a, b))).quad(0, math.dist(a, b), LG, -2.2, .03, P, color='#3a4044')
    m.box(66.4, 70.5, LG, 12.4, 11.5, .25, P, color='#b9b7ad', skip='B')
    rnd = random.Random(3)
    for i in range(4):
        for j in range(3):
            x, y = 62.4 + i * 2.7, 66.8 + j * 3.6
            m.box(x, y, LG + .25, 1.9, 1.6, 1.6 + rnd.random() * .7, P, color=rnd.choice(('#c9cbc6', '#b4b8b6', '#d5d4cc')), skip='B')
            m.box(x, y - .95, LG + .5, 1.5, .28, 1.2, P, color='#9aa09f')
    for a, b in (((60.0, 64.6), (72.8, 64.6)), ((72.8, 64.6), (72.8, 76.4)), ((72.8, 76.4), (60.0, 76.4)), ((60.0, 76.4), (60.0, 64.6))):
        w = Face(m, a, b)
        for i in range(int(w.len / .45)):
            q = w.p(i * .45, 0, 0); m.box(q[0], q[1], LG, .04, .04, 1.9, P, color='#8f979a', skip='TB')
        w.box(0, w.len, LG + 1.8, LG + 1.86, .03, P, back=-.03, color='#8f979a')
    return flatten(m)


NODES = dict(ext_facade_south=facade_south, ext_facade_east=facade_east, ext_facade_north=facade_north, ext_facade_west=None, ext_entrance_south=entrance_south,
             ext_carpark=carpark, ext_drum=drum, ext_roof=roof, ext_skylight=skylight, ext_plant_ne=plant_ne)


def facade_west():
    """West gable behind the drum: the short wall runs that close the main box towards the car park."""
    m = MB('ext_facade_west')
    pts = [(-51.7, YN), (-51.7, 43.7), (-50.0, 43.7), (-50.0, 37.2), (-45.29, 36.26), (-51.63, 4.63), (-56.7, 5.5), (-56.7, -.7), (-65.5, -.7), (-65.4, -6.3), (XW, -16.4), (XW, -18.0)]
    for a, b in zip(pts[:-1], pts[1:]):
        w = Face(m, a, b)
        for z0, z1, k in ((LG, zD, 'x_clad_taupe'), (zD, zB, 'x_clad_blue'), (zB, zA, 'x_clad_taupe'), (zA, RF, 'x_clad_blue')):
            w.quad(0, w.len, z0, z1, 0, k)
    return flatten(m)


NODES['ext_facade_west'] = facade_west
NODES['ext_state_2026'] = lambda: ST['new']          # last: the facade functions fill them
NODES['ext_wraps_2023'] = lambda: ST['old']
