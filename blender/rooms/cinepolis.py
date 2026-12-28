"""Cinepolis: double-height lobby (int25, official interior-1) and the ten auditoriums (seat rows traced from the TF and 4F plans).

Lobby positions were solved from int25: the photo looks due east from (15.1, -0.3), eye at 1.46 m; the black sign band is the
edge of the 4F slab at e = 24.73, the column stands on grid (25.0, -6.6), the snack counter front runs along e = 29.3.
Auditoriums span both storeys: the doors are at the back on 4F (+18.0), the front rows stand near TF level (+13.5)."""
from . import paint as P
from .kit import *            # noqa: F401,F403

Z, Z4 = FLOOR['TF'], FLOOR['4F']
VOID = [(8.03, 4.05), (8.03, -1.72), (10.39, -1.72), (10.39, -9.99), (16.3, -9.99), (16.3, -6.3), (24.73, -6.3), (24.73, 4.05)]
WARM_WHITE, INK, BRONZE = '#efe9df', '#141416', '#bd8142'


def cells():
    return {
        'led': (P.ledwall, 512, 128), 'counter': (P.counter_glow, 512, 96), 'brick': (P.brick, 128, 96, '#9a5c3c', '#4c3426', 14, 6),
        'lattice': (P.lattice, 96, 192, '#d9982c', '#6a4212', .5), 'menu': (P.menu, 384, 96, '#16171a', '#ffb52e', 7), 'menu2': (P.menu, 384, 96, '#7a1a1c', '#ffd04a', 9),
        'poster1': (P.poster, 96, 144, '#1f3a5f', '#d9622f', 1), 'poster2': (P.poster, 96, 144, '#3a1238', '#e0a03a', 2), 'poster3': (P.poster, 96, 144, '#0f3a36', '#c9d04a', 3),
        'fridge': (P.fridge, 96, 144), 'equip': (P.equipment, 256, 96), 'screen': (P.arcade, 96, 64, 0, .9), 'dir': (P.board, 64, 160, '#141416', 2, .5),
        'marble': (P.wood, 128, 64, '#e6ddd0', 3), 'fabric': (P.tiles, 128, 128, '#3a2228', '#24151a', 4, 4, 2, False),
    }


# ------------------------------------------------------------------ lobby
def columns(m):
    """Fat white drums with glowing grooves; the one at the inner corner of the void runs through both storeys."""
    for x, y, h in ((25.02, -6.6, 2.97), (16.6, -6.6, 9.25), (25.02, -14.6, 2.97)):
        r, z = .88, Z + .006
        m.cyl(x, y, z, r + .02, .10, 'A', n=28, color='#c9b48a', caps='')
        m.poly([(x + (r + .55) * math.cos(a), y + (r + .55) * math.sin(a), z + .003) for a in np.linspace(0, 2 * PI, 33)[:-1]], 'A', color='#cbb38c')
        z += .10
        k = 0
        while z < Z + h - .05:
            hh = min(.60, Z + h - z)
            m.cyl(x, y, z, r, hh, 'A', n=28, color=WARM_WHITE, caps='TB' if k < 5 else 'T')
            z += hh
            if z < Z + h - .1:
                ring = [(x + (r - .03) * math.cos(a), y + (r - .03) * math.sin(a)) for a in np.linspace(0, 2 * PI, 29)[:-1]]
                for i in range(28):
                    a, b = ring[i], ring[(i + 1) % 28]
                    m.cq((*a, z), (*b, z), (*b, z + .045), (*a, z + .045), 'warm', u=(.5, .5), v=(.5, .5))
            z += .045
            k += 1


def rings(m):
    """Five arcs of bronze rail with a light line and chain curtains; rails about 5.2 m above the floor."""
    top = Z + 5.24
    for cx, cy, r, a0, a1, drop, up in ((19.1, -.40, 2.12, 28, 205, 1.05, .0), (20.4, -.90, 1.70, -52, 92, 1.05, .0), (21.6, -2.5, 1.78, 96, 222, 1.0, .10),
                                        (17.2, -.95, 1.62, -78, 62, 1.10, .30), (15.4, -2.6, 2.0, 40, 200, 1.05, .22)):
        n = max(10, int(abs(a1 - a0) / 7))
        A = np.radians(np.linspace(a0, a1, n + 1))
        z = top + up
        P_ = [(cx + r * math.cos(a), cy + r * math.sin(a)) for a in A]
        m.sweep([(-.05, 0), (.05, 0), (.05, .36), (-.05, .36), (-.05, 0)], P_, 'A', color='#a4662a', smooth=False, z=z)
        inner = [(cx + (r - .062) * math.cos(a), cy + (r - .062) * math.sin(a)) for a in A]
        for i in range(n):                                         # light line on the inner face, just above the curtain
            p, q = inner[i], inner[i + 1]
            for f in ((p, q), (q, p)):
                m.cq((*f[0], z - .01), (*f[1], z - .01), (*f[1], z + .035), (*f[0], z + .035), 'warm', u=(.5, .5), v=(.5, .5))
        u = 0.0
        for i in range(n):
            p, q = P_[i], P_[i + 1]
            l = math.dist(p, q)
            m.add([(*p, z - drop), (*q, z - drop), (*q, z), (*p, z)], [(0, 1, 2, 3)], 'em_gold_fringe',
                  uvs=[(u / 1.6, 0), ((u + l) / 1.6, 0), ((u + l) / 1.6, 1), (u / 1.6, 1)])
            u += l
        for i in (1, n // 2, n - 1):
            m.b(*P_[i], z + .36, .02, .02, Z4 + 4.85 - z - .36, '#17181a', skip='TB')


def lobby(m):
    z = Z + .017
    # north wall: black gloss panels, LED wall 0.8 to 3.96 m up, pale plinth line
    y = 3.93
    for i in range(6):
        a, b = 11.0 + i * 2.27, 11.0 + (i + 1) * 2.27
        for z0, z1 in ((.10, 4.4), (4.4, 9.2)):
            m.add([(a, y, z + z0), (b, y, z + z0), (b, y, z + z1), (a, y, z + z1)], [(0, 1, 2, 3)], 'gloss_black')
    for i in range(1, 6):                                          # hairline joints
        m.b(11.0 + i * 2.27, y - .003, z + 3.98, .008, .004, 5.2, '#3a3b3f', skip='NTB')
    m.b(17.8, y - .004, z + 4.4, 13.6, .004, .008, '#3a3b3f', skip='NEW')
    m.b(17.8, y - .02, z, 13.6, .06, .09, '#d9cdb8', skip='NB')
    m.cb(17.75, y - .07, z + .80, 13.1, .10, 3.16, 'led', side='#17181a', skip='N')
    # sign band stays empty for the app; four round air nozzles above it, timber slats over the slab edge
    for yy in (2.02, -.15, -2.23, -4.54):
        for rr, xx, c in ((.27, 24.665, '#26272a'), (.20, 24.655, '#0b0b0c'), (.09, 24.645, '#3a3b3f')):
            m.poly([(xx, yy - rr * math.cos(a), z + 4.40 + rr * math.sin(a)) for a in np.linspace(0, 2 * PI, 17)[:-1]], 'A', color=c)
    m.b(24.66, -.95, z + 4.96, .02, 9.9, 2.16, '#2a1a10', skip='E')
    for i in range(15):
        m.b(24.61, -.95, z + 4.99 + i * .14, .07, 9.9, .08, '#b27a3e', skip='E')
    # black gloss band round the inner edges of the double height, 2.88 to 4.94 m: the shell's slab edge is pale there
    k = .035
    for (xa, ya), (xb, yb_) in (((24.73 - k, 4.0), (24.73 - k, -6.3 + k)), ((24.73 - k, -6.3 + k), (17.5, -6.3 + k)), ((16.3 - k, -7.5), (16.3 - k, -9.99 + k)),
                                ((16.3 - k, -9.99 + k), (10.39 + k, -9.99 + k)), ((10.39 + k, -9.99 + k), (10.39 + k, -1.72))):
        n = max(1, round(math.dist((xa, ya), (xb, yb_)) / 2.4))
        for i in range(n):
            a = (xa + (xb - xa) * i / n, ya + (yb_ - ya) * i / n)
            b = (xa + (xb - xa) * (i + 1) / n, ya + (yb_ - ya) * (i + 1) / n)
            m.add([(*b, z + 2.88), (*a, z + 2.88), (*a, z + 4.94), (*b, z + 4.94)], [(0, 1, 2, 3)], 'gloss_black')
    for x, y in ((25.02, 4.19), (25.02, -6.6)):                    # the shell's white 4F columns beside the slats
        m.b(x, y, Z4 + .02, .96, .96, 4.85, INK, skip='TB')
    # snack counter, long folded light front (e = 29.3), black end block and directory pylon
    x, y0, y1 = 29.30, -16.6, -1.9
    n = 3
    for i in range(n):
        a, b = y1 + (y0 - y1) * i / n, y1 + (y0 - y1) * (i + 1) / n
        m.cq((x, a, z), (x, b, z), (x, b, z + 1.04), (x, a, z + 1.04), 'counter', u=((0, 1) if i == 0 else (.18, .98)))
    m.b(x + .42, (y0 + y1) / 2, z + 1.04, .96, y1 - y0 + .1, .06, '#33261f')
    m.b(x + .42, y1 + .03, z, .82, .06, 1.04, '#33261f', skip='BT')
    m.b(x + .42, y0 - .03, z, .82, .06, 1.04, '#33261f', skip='BT')
    m.b(x + .80, (y0 + y1) / 2, z, .04, y1 - y0, 1.04, '#4a3a30', skip='BT')
    m.glow(x - .02, (y0 + y1) / 2 - .5, z + .012, .03, y1 - y0 - 1.4, .02, 'warm', skip='BE')
    m.cb(x + .35, y1 + .45, z, .9, .16, 2.55, 'dir', faces='W', side=INK, skip='B')
    m.cb(x - .12, y1 + .45, z, .04, .62, 2.55, 'dir', faces='W', side=INK, skip='B')
    # behind it: brick wall, back counter with machines, fridges, canted row of menu screens
    xb = 31.36
    for i in range(6):
        a, b = y1 - i * 2.45, y1 - (i + 1) * 2.45
        m.cq((xb, a, z), (xb, b, z), (xb, b, z + 2.85), (xb, a, z + 2.85), 'brick', u=(0, 1), v=(0, 1))
        m.b(xb - .33, (a + b) / 2, z, .62, 2.40, .90, '#3a2c24', skip='EB')
        m.b(xb - .33, (a + b) / 2, z + .90, .66, 2.45, .04, '#c9beac', skip='E')
        if i in (1, 4):
            for o in (-.5, .3):
                m.cb(xb - .34, (a + b) / 2 + o, z + .94, .55, .68, .02, 'white', faces='', color='#c9beac')
                m.cb(xb - .36, (a + b) / 2 + o, z + .02, .70, .72, 1.98, 'fridge', faces='W', side='#17181a', skip='EB')
        else:
            m.cb(xb - .30, (a + b) / 2 + .55, z + .94, .50, 1.10, .56, 'equip', faces='W', side='#a9adb0', skip='EB')
            # popcorn warmer: lit glass box with a dark hood
            m.glow(xb - .32, (a + b) / 2 - .62, z + 1.02, .46, .74, .42, 'warm', skip='E')
            m.b(xb - .32, (a + b) / 2 - .62, z + .94, .50, .78, .10, '#8a1f1c', skip='E')
            m.b(xb - .32, (a + b) / 2 - .62, z + 1.44, .52, .80, .20, '#8a1f1c', skip='E')
    for i in range(12):                                            # menu row
        yy = y1 - .75 - i * 1.18
        c = 'menu' if i % 5 != 3 else 'menu2'
        a, b = yy + .54, yy - .54
        m.cq((30.35, a, z + 2.13), (30.35, b, z + 2.13), (30.20, b, z + 2.72), (30.20, a, z + 2.72), c, u=((i % 4) / 4, (i % 4 + 1) / 4))
        m.add([(30.39, b, z + 2.13), (30.39, a, z + 2.13), (30.24, a, z + 2.72), (30.24, b, z + 2.72)], [(0, 1, 2, 3)], 'A', color=INK)
    for i in range(6):                                             # tills
        yy = y1 - 1.6 - i * 2.3
        m.b(x + .50, yy, z + 1.10, .10, .34, .26, INK, skip='B')
        m.b(x + .30, yy + .55, z + 1.10, .22, .30, .05, '#b0452a', skip='B')
    # round ticket desk with a lit plinth (22, -8.7)
    c, r = (21.9, -8.7), 1.68
    A = np.radians(np.linspace(-8, 262, 37))
    ring = lambda q: [(c[0] + q * math.cos(a), c[1] + q * math.sin(a)) for a in A]
    m.sweep([(-.52, 0), (-.06, 0), (-.06, .07), (0, .12), (.03, .98), (.03, 1.06), (-.55, 1.06), (-.55, 0)], ring(r), 'A', color='#efe8da', z=z, smooth=False)
    pr = ring(r - .045)
    for i in range(36):
        p, q = pr[i], pr[i + 1]
        m.cq((*p, z + .005), (*q, z + .005), (*q, z + .075), (*p, z + .075), 'warm', u=(.5, .5), v=(.5, .5))
    for a in (20, 80, 140, 200):
        t = math.radians(a)
        m.b(c[0] + (r - .28) * math.cos(t), c[1] + (r - .28) * math.sin(t), z + 1.06, .06, .40, .28, INK, rz=t, skip='B')
    # self-service ticket kiosks along the west side
    for i in range(4):
        yy = -5.2 - i * 1.25
        m.b(11.35, yy, z, .42, .62, 1.0, '#26272a', skip='B')
        m.cb(11.40, yy, z + 1.0, .16, .62, .85, 'screen', faces='E', side='#26272a', u=(0, 1))
        m.glow(11.565, yy, z + .15, .01, .40, .02, 'warm', skip='W')
    # golden lattice portal and posters on the auditorium side of the passage (e = 36.45)
    for i in range(3):
        a, b = 3.55 - i * 1.0, 2.60 - i * 1.0
        m.cq((36.44, a, z), (36.44, b, z), (36.44, b, z + 2.6), (36.44, a, z + 2.6), 'lattice')
    for i, k in enumerate(('poster1', 'poster2', 'poster3')):
        yy = 3.35
        xx = 26.3 + i * 1.5
        m.cb(xx, yy, z + .10, 1.0, .16, 1.75, k, faces='S', side=INK)
        m.b(xx, yy, z, 1.06, .5, .10, INK, skip='B')
    # lounge under the gallery: round tables with tub chairs
    for i, (x_, y_) in enumerate(((13.3, -12.4), (17.0, -11.6), (13.2, -15.4), (17.3, -14.8))):
        m.cyl(x_, y_, z, .035, .50, 'A', n=6, color='#8d6a3a', caps='')
        m.cyl(x_, y_, z + .50, .38, .03, 'A', n=16, color='#e6ddd0', caps='TB')
        for j in range(3):
            t = j * 2 * PI / 3 + i * .5
            s = piece('tub', tub)
            m.stamp(s, x_ + .92 * math.cos(t), y_ + .92 * math.sin(t), z, t + PI / 2)
    # rope posts in front of the counter
    for i in range(6):
        yy = -3.2 - i * 2.4
        m.cyl(28.0, yy, z, .15, .02, 'A', n=10, color='#b9bcc0', caps='T')
        m.cyl(28.0, yy, z + .02, .022, .93, 'A', n=6, color='#b9bcc0', caps='T')


def tub():
    m = RB()
    m.cyl(0, 0, .10, .32, .32, 'A', n=12, color='#5a2a30', caps='T')
    A = np.radians(np.linspace(200, 340, 9))
    m.sweep([(0, .10), (.09, .10), (.09, .72), (0, .72), (0, .10)], [(.30 * math.cos(a), -.30 * math.sin(a)) for a in A][::-1], 'A', color='#6b343a')
    return m


def lobby_ceiling():
    m = RB('ceiling')
    # black battens over the double height, copper soffit over the counter side with small downlights (int25)
    z = Z4 + 4.85
    x0, x1 = 10.6, 24.6
    for i in range(34):
        y = 3.85 - i * .30
        a = x0 if y > -9.8 else x0
        b = x1 if y > -6.2 else 16.2
        if y < -9.8:
            break
        m.b((a + b) / 2, y, z, b - a, .09, .14, '#131315', skip='T')
    zc = Z + 2.965
    poly = [(24.95, 3.7), (31.4, 3.7), (31.4, -17.0), (17.6, -17.0), (17.6, -6.6), (24.95, -6.6)]
    m.floorpoly(poly, zc, BRONZE, down=True)
    for i in range(4):
        for j in range(9):
            x, y = 19.0 + i * 3.6, 2.6 - j * 2.3
            if in_poly((x, y), poly) and edge_dist((x, y), poly) > .3 and math.hypot(x - 25.02, y + 6.6) > 1.1 and math.hypot(x - 25.02, y + 14.6) > 1.1:
                m.glow(x, y, zc - .012, .14, .14, .01, 'warm', skip='T')
    for y in (-3.0, -8.2, -13.4):                                  # slim light lines over the queue
        m.glow(27.3, y, zc - .02, .04, 3.4, .015, 'shop', skip='T')
    return m


# ------------------------------------------------------------------ auditoriums
def rows(a, b, n):
    return [a + (b - a) * i / (n - 1) for i in range(n)]


# e positions of rows (front to back) and seat blocks (row range, n0, n1), read from the 4F sheet at 6.766 px/m
W_ROWS, E_ROWS = rows(15.55, 25.12, 9), rows(42.95, 33.35, 9)
AUDI = {
    '6':  dict(x=W_ROWS, blocks=[((0, 8), 5.95, 13.40), ((4, 8), 14.55, 16.55)], sofa=(26.75, 5.6, 12.6)),
    '7':  dict(x=W_ROWS, blocks=[((0, 8), 18.60, 26.05), ((4, 8), 27.25, 29.25)], sofa=(26.75, 18.3, 25.3)),
    '8':  dict(x=W_ROWS, blocks=[((0, 8), 33.75, 40.65), ((4, 8), 30.00, 32.45)], sofa=(26.75, 33.9, 41.3)),
    '4':  dict(x=E_ROWS, blocks=[((0, 8), -6.55, .35), ((4, 8), 1.45, 3.75)], sofa=(31.65, -7.3, -.1)),
    '9':  dict(x=E_ROWS, blocks=[((0, 8), 21.45, 28.30), ((4, 8), 29.50, 31.80), ((0, 8), 18.55, 20.40)], sofa=(31.65, 19.0, 27.6)),
    '10': dict(x=E_ROWS, blocks=[((0, 8), 36.15, 43.05), ((4, 8), 32.60, 34.95)], sofa=(31.65, 36.6, 43.7)),
    '5':  dict(x=rows(42.15, 32.35, 8), blocks=[((0, 7), 13.65, 16.05), ((0, 7), 10.90, 13.25), ((0, 7), 8.10, 10.45)], sofa=None, pitch=.60),
    '2':  dict(x=rows(39.85, 24.60, 14), blocks=[((0, 13), -23.0, -15.0), ((0, 13), -14.0, -10.9), ((0, 13), -26.9, -24.1)], sofa=(22.55, -17.6, -11.0), curve=.012),
    '3':  dict(x=rows(41.6, 26.9, 13), blocks=[((0, 12), -41.3, -33.6), ((0, 12), -32.5, -29.3), ((0, 12), -46.0, -42.4)], sofa=None, curve=.010),
}


def seat():
    """Tip-up cinema seat, 24 triangles; faces -y."""
    m = RB('seat')
    c, d = '#a3242e', '#1c1b20'
    m.box(0, 0, .30, .46, .46, .16, 'paint', color=c, skip='BN')
    q = [(-.23, .20, .40), (.23, .20, .40), (.23, .30, 1.02), (-.23, .30, 1.02)]
    k = [(x, y + .09, z) for x, y, z in q]
    m.add(q + k, [(0, 1, 2, 3), (5, 4, 7, 6), (3, 2, 6, 7), (4, 0, 3, 7), (1, 5, 6, 2)], 'paint', color=c)
    m.box(.265, .04, .30, .07, .44, .32, 'paint', color=d, skip='BNS')
    return m


def recliner():
    """Back-row sofa seat, 40 triangles; faces -y."""
    m = RB('recliner')
    c = '#3b2a30'
    m.box(0, -.05, .10, .62, .85, .36, 'paint', color=c, skip='B')
    q = [(-.31, .34, .40), (.31, .34, .40), (.31, .52, 1.10), (-.31, .52, 1.10)]
    k = [(x, y + .14, z) for x, y, z in q]
    m.add(q + k, [(0, 1, 2, 3), (5, 4, 7, 6), (3, 2, 6, 7), (4, 0, 3, 7), (1, 5, 6, 2)], 'paint', color=c)
    for s in (-1, 1):
        m.box(s * .38, .05, .0, .14, .95, .60, 'paint', color='#2a1d22', skip='B')
    return m


def tiers(xs, sgn, x_back, x_wall, x_tf):
    """Tread height per row. The deck stays above the TF corridor ceiling (3.0 m) where it oversails the corridor."""
    n = len(xs)
    z0, z1 = Z + .32, Z4 + .016
    zc = Z + 3.06
    H = []
    for x in xs:
        if (x - x_tf) * sgn > 0:                                   # in front of the TF back wall
            f = (x - xs[0]) / (x_tf - xs[0])
            H.append(z0 + (zc - z0) * max(0, min(1, f)))
        else:
            f = (x - x_tf) / (x_back - x_tf)
            H.append(zc + (z1 - zc) * max(0, min(1, f)))
    return H


SPLIT = Z + 3.0                                                   # storey line: what is above goes to room_4F-CINEPOLIS_upper


def clad_columns(m, up, polys, color):
    """Dark casing round the shell's white columns that stand in auditorium walls."""
    for lv, z0, z1, t in (('TF', Z + .02, SPLIT, m), ('4F', Z4 + .02, Z4 + 4.95, up)):
        for x, y in LEVEL[lv]['columns']:
            if in_poly((x, y), polys[lv]) or edge_dist((x, y), polys[lv]) < .44:
                t.b(x, y, z0, .94, .94, z1 - z0, color, skip='B')


def audi(no, seats, sofas, screens, over):
    """Rake, linings and door of one auditorium; sgn = direction of view (+1 looks east)."""
    d = AUDI[no]
    lo, up = AREA[f'TF-AUDI-{no}']['polygon'], AREA[f'4F-AUDI-{no}']['polygon']
    bx = lambda p: (min(q[0] for q in p), min(q[1] for q in p), max(q[0] for q in p), max(q[1] for q in p))
    l, u = bx(lo), bx(up)
    xs = d['x']
    sgn = 1 if xs[0] > xs[-1] else -1
    y0, y1 = max(l[1], u[1]) + .10, min(l[3], u[3]) - .10
    wall = (min(l[2], u[2]) - .10) if sgn > 0 else (max(l[0], u[0]) + .10)          # screen end
    x_tf = l[0] if sgn > 0 else l[2]
    back = u[0] + .10 if sgn > 0 else u[2] - .10
    pitch = abs(xs[0] - xs[1])
    x_back = xs[-1] - sgn * pitch * .5
    H = tiers(xs, sgn, xs[-1], wall, x_tf)
    m = RB()
    dark, carpet, line = '#241f26', '#33242b', '#ffd59a'
    top = Z4 + 4.95
    prof = []                                                      # (x at the front of the tread, height)
    for i, x in enumerate(xs):
        prof.append((x + sgn * pitch * .5, H[i]))
    zf = Z + .02
    Q = lambda a, b: (a, b) if sgn > 0 else (b, a)
    # flat floor at the screen, then risers and treads, then the back landing at 4F level
    a, b = Q(prof[0][0], wall)
    m.add([(a, y0, zf), (b, y0, zf), (b, y1, zf), (a, y1, zf)], [(0, 1, 2, 3)], 'A', color=dark)
    zp = zf
    for i, (x, h) in enumerate(prof):
        x2 = prof[i + 1][0] if i + 1 < len(prof) else back
        q = [(x, y0, zp), (x, y1, zp), (x, y1, h), (x, y0, h)]
        m.add(q if sgn > 0 else q[::-1], [(0, 1, 2, 3)], 'A', color='#1a161b')
        a, b = Q(x2, x)
        m.add([(a, y0, h), (b, y0, h), (b, y1, h), (a, y1, h)], [(0, 1, 2, 3)], 'A', color=carpet)
        zp = h
    # half steps and step lights in the aisles
    free = []
    B = sorted((min(b[1:]), max(b[1:])) for b in d['blocks'])
    e = y0
    for s0, s1 in B:
        if s0 - e > .75:
            free.append((e, s0))
        e = max(e, s1)
    if y1 - e > .75:
        free.append((e, y1))
    for i, (x, h) in enumerate(prof):
        rise = h - (prof[i - 1][1] if i else zf)
        for f0, f1 in free:
            w = min(1.15, f1 - f0 - .1)
            c = f0 + w / 2 + .05 if f0 > y0 + .01 or f1 - f0 < 1.4 else f1 - w / 2 - .05
            if rise > .26:
                m.b(x + sgn * .16, c, h - rise, .32, w, rise / 2, carpet, skip='B')
            m.glow(x + sgn * .004, c, h - .035, .012, w * .7, .02, 'warm', skip='B')
    # wall linings: they follow the rake, so nothing hangs into the corridor below
    pts = [(wall, zf)] + [q for i, (x, h) in enumerate(prof) for q in ((x, prof[i - 1][1] if i else zf), (x, h))] + [(back, prof[-1][1])]
    for y, face in ((y0, 1), (y1, -1)):
        for (xa, za), (xb, zb) in zip(pts[:-1], pts[1:]):
            if abs(xa - xb) < .01:
                continue
            q = [(xa, y, za), (xb, y, zb), (xb, y, top), (xa, y, top)]
            s = (1 if xb > xa else -1) * -face
            v1 = min(1.0, (top - za) / 6)
            uu = (0, min(1, abs(xa - xb) / 2.2))
            if max(za, zb) < SPLIT:
                q0 = [q[0], q[1], (xb, y, SPLIT), (xa, y, SPLIT)]
                m.cq(*(q0 if s > 0 else (q0[1], q0[0], q0[3], q0[2])), 'fabric', u=uu, v=(0, .5))
                q = [(xa, y, SPLIT), (xb, y, SPLIT), q[2], q[3]]
            over.cq(*(q if s > 0 else (q[1], q[0], q[3], q[2])), 'fabric', u=uu, v=(0, v1))
        k = max(2, int(abs(back - wall) / 4.6))
        for i in range(k):                                         # wall lights
            x = wall + (back - wall) * (i + .5) / k
            hz = np.interp(abs(x - wall), [abs(p[0] - wall) for p in pts], [p[1] for p in pts]) + 2.3
            t = m if hz + .5 < SPLIT else over
            t.b(x, y + face * .05, hz, .16, .10, .42, '#17151a', skip='S' if face > 0 else 'N')
            t.glow(x, y + face * .06, hz + .42, .13, .08, .012, 'warm', skip='B')
            t.glow(x, y + face * .06, hz - .012, .13, .08, .012, 'warm', skip='T')
    q = [(back, y0, prof[-1][1]), (back, y1, prof[-1][1]), (back, y1, top), (back, y0, top)]
    over.add(q[::-1] if sgn > 0 else q, [(0, 1, 2, 3)], 'A', color='#2a1c22')
    for t, za, zb in ((m, zf, SPLIT), (over, SPLIT, top)):
        t.add([(wall, y0, za), (wall, y1, za), (wall, y1, zb), (wall, y0, zb)][::1 if sgn < 0 else -1], [(0, 1, 2, 3)], 'A', color='#0f0e11')
    clad_columns(m, over, dict(TF=lo, **{'4F': up}), '#2a2127')
    yc = (y0 + y1) / 2
    over.b(back + sgn * .06, y1 - 1.1 if no in ('6', '7', '8', '4', '9') else yc, prof[-1][1], .06, 1.5, 2.15, '#15121a', skip='B')
    # screen on a black frame
    w = min((y1 - y0) * .92, 17.0)
    hs = min(w / (1.9 if no == '3' else 2.2), 8.4)
    zs = max(Z + 1.15, Z + 5.0 - hs / 2)
    xs_ = wall - sgn * .16
    over.b(wall - sgn * .06, yc, zs - .14, .10, w + .28, hs + .28, '#08080a')
    q = [(xs_, yc - w / 2, zs), (xs_, yc + w / 2, zs), (xs_, yc + w / 2, zs + hs), (xs_, yc - w / 2, zs + hs)]
    uv = [(1, 0), (0, 0), (0, 1), (1, 1)] if sgn > 0 else [(0, 0), (1, 0), (1, 1), (0, 1)]
    if sgn > 0:
        q, uv = [q[1], q[0], q[3], q[2]], [uv[1], uv[0], uv[3], uv[2]]
    screens.add(q, [(0, 1, 2, 3)], 'em_screen_cinema', uvs=uv)
    # seats
    n0 = len(seats)
    sp = d.get('pitch', .56)
    rz = PI / 2 if sgn > 0 else -PI / 2                             # local -y looks at the screen
    for (r0, r1), a, b in d['blocks']:
        k = max(1, int(round((b - a) / sp)))
        for i in range(r0, r1 + 1):
            for j in range(k):
                y = a + (b - a) * (j + .5) / k
                off = d.get('curve', 0) * (y - yc) ** 2 * sgn * .5
                if y0 + .25 < y < y1 - .25:
                    seats.append((xs[i] - sgn * .06 + min(abs(off), .22) * (1 if off > 0 else -1), y, H[i], rz))
    if d['sofa']:
        x, a, b = d['sofa']
        k = int((b - a) / .92)
        for j in range(k):
            sofas.append((x, a + (b - a) * (j + .5) / k, prof[-1][1], rz))
    return m, len(seats) - n0


def junior(seats, sofas, screens, over):
    """Audi 1 runs north-south: doors at the north end on 4F, screen on the south wall, bean-bag pods in front."""
    lo, up = AREA['TF-AUDI-1']['polygon'], AREA['4F-AUDI-1']['polygon']
    x0, x1, ys, yb, y_tf = 8.72, 21.05, -35.30, -12.42, -20.77
    m = RB()
    rowsn = [(-17.4, 0), (-18.6, 0), (-19.8, 0), (-21.0, 0), (-22.25, 0), (-24.1, 1), (-26.0, 1), (-27.9, 1), (-29.8, 1)][::-1]
    H, k = [], len(rowsn)
    zc, z0, z1 = Z + 3.06, Z + .30, Z4 + .016
    for y, _ in rowsn:
        H.append(z0 + (zc - z0) * (y - rowsn[0][0]) / (y_tf - rowsn[0][0]) if y < y_tf else zc + (z1 - zc) * (y - y_tf) / (-17.4 - y_tf))
    zf, zp = Z + .02, Z + .02
    m.add([(x0, ys, zf), (x1, ys, zf), (x1, rowsn[0][0] - .8, zf), (x0, rowsn[0][0] - .8, zf)], [(0, 1, 2, 3)], 'A', color='#2a2f4a')
    prof = []
    pal = ('#e0a52c', '#3f9fb5', '#c8452f', '#6fae4a', '#7a5fb0')
    for i, (y, pod) in enumerate(rowsn):
        yf = y - (.80 if pod else .60)
        yn = rowsn[i + 1][0] - (.80 if rowsn[i + 1][1] else .60) if i + 1 < k else yb
        m.add([(x0, yf, zp), (x1, yf, zp), (x1, yf, H[i]), (x0, yf, H[i])], [(0, 1, 2, 3)], 'A', color='#1f2338')
        m.add([(x0, yf, H[i]), (x1, yf, H[i]), (x1, yn, H[i]), (x0, yn, H[i])], [(0, 1, 2, 3)], 'A', color='#343a5c')
        m.glow((x0 + x1) / 2 + 4.6, yf - .004, H[i] - .035, 1.2, .012, .02, 'warm', skip='B')
        prof.append((yf, H[i]))
        zp = H[i]
        if pod:                                                    # five shared pods per tier
            for j in range(5):
                x = 10.9 + j * 1.45
                m.b(x, y + .05, H[i], 1.25, .95, .34, pal[(i + j) % 5], bevel=.06)
                m.b(x, y + .52, H[i], 1.25, .18, .85, pal[(i + j) % 5], bevel=.05)
        else:
            for a, b in ((10.75, 17.4), (18.55, 20.6)):
                n = int(round((b - a) / .56))
                seats += [(a + (b - a) * (j + .5) / n, y, H[i], 0) for j in range(n)]
    top = Z4 + 4.95
    pts = [(ys, zf)] + [q for i, (y, h) in enumerate(prof) for q in ((y, prof[i - 1][1] if i else zf), (y, h))] + [(yb, H[-1])]
    for x, f in ((x0, 1), (x1, -1)):
        for (ya, za), (yb_, zb) in zip(pts[:-1], pts[1:]):
            if abs(ya - yb_) < .01:
                continue
            q = [(x, ya, za), (x, yb_, zb), (x, yb_, top), (x, ya, top)]
            c = '#28406a' if int(-ya) % 2 else '#22365a'
            if max(za, zb) < SPLIT:
                q0 = [q[0], q[1], (x, yb_, SPLIT), (x, ya, SPLIT)]
                m.add(q0 if f < 0 else q0[::-1], [(0, 1, 2, 3)], 'A', color=c)
                q = [(x, ya, SPLIT), (x, yb_, SPLIT), q[2], q[3]]
            over.add(q if f < 0 else q[::-1], [(0, 1, 2, 3)], 'A', color=c)
    over.add([(x1, yb, H[-1]), (x0, yb, H[-1]), (x0, yb, top), (x1, yb, top)][::-1], [(0, 1, 2, 3)], 'A', color='#22365a')
    for t, za, zb in ((m, zf, SPLIT), (over, SPLIT, top)):
        t.add([(x0, ys, za), (x1, ys, za), (x1, ys, zb), (x0, ys, zb)][::-1], [(0, 1, 2, 3)], 'A', color='#0f0e11')
    clad_columns(m, over, dict(TF=lo, **{'4F': up}), '#22365a')
    w, hs, xc, zs = 10.8, 4.9, (x0 + x1) / 2, Z + 2.2
    over.b(xc, ys + .06, zs - .14, w + .28, .10, hs + .28, '#08080a')
    q = [(xc + w / 2, ys + .16, zs), (xc - w / 2, ys + .16, zs), (xc - w / 2, ys + .16, zs + hs), (xc + w / 2, ys + .16, zs + hs)]
    screens.add(q, [(0, 1, 2, 3)], 'em_screen_cinema', uvs=[(0, 0), (1, 0), (1, 1), (0, 1)])
    return m


def build():
    R = Room('room_TF-CINEPOLIS', cells(), 1024, 2.0, .5)
    m = RB()
    columns(m)
    rings(m)
    lobby(m)
    R.node('unit_TF-CINEPOLIS_dress', m, dict(unit='TF-CINEPOLIS'))
    R.node('room_TF-CINEPOLIS_ceiling', lobby_ceiling(), dict(role='ceiling'))
    seats, sofas, screens, over = [], [], RB(), RB()
    j = junior(seats, sofas, screens, over)
    R.node('asset_auditorium_1', j, dict(unit='4F-003', areas=['TF-AUDI-1', '4F-AUDI-1'], seats=len(seats)))
    for no in ('2', '3', '4', '5', '6', '7', '8', '9', '10'):
        a, n = audi(no, seats, sofas, screens, over)
        R.node(f'asset_auditorium_{no}', a, dict(unit='4F-003', areas=[f'TF-AUDI-{no}', f'4F-AUDI-{no}'], seats=n))
    R.node('room_4F-CINEPOLIS_upper', over, dict(role='upper', level='4F'))
    R.node('room_TF-CINEPOLIS_screens', screens)
    R.inst('inst_seat', seat(), seats)
    R.inst('inst_recliner', recliner(), sofas)
    print('seats', len(seats), 'recliners', len(sofas), '(published total 1,623)')
    return R


FILL = [(17, -1, Z + 7.5, 12, 8, 700), (21, -11, Z + 2.8, 8, 8, 320), (28, -6, Z + 2.8, 5, 18, 420)]
OPEN = [(lv, AREA[a]['polygon']) for a in AREA for lv in ('TF', '4F') if a.startswith(lv + '-AUDI')]      # shell slabs that must be open, see README
LOBBY = dict(levels=('TF', '4F'), lamps=FILL, exposure=.55, samples=48)
VIEWS = {
    'int25': dict(eye=(15.07, -.29, Z + 1.46), yaw=0, lens=16, shift=.096, size=(960, 640), photo='interior/int25_cinepolis_lobby.jpg', **LOBBY),
    'interior1': dict(eye=(12.2, 2.6, Z + 1.55), yaw=-30, lens=15, shift=.12, size=(600, 800), photo='official/interior-1.jpg', **LOBBY),
    'audi9': dict(eye=(31.9, 24.0, Z4 + 2.2), at=(47, 25.5, Z + 3.0), lens=17, size=(900, 560), samples=40, levels=(), exposure=1.6, sky=.35),
    'top': dict(eye=(30, -52, Z4 + 44), at=(29, -1, Z), lens=30, size=(1000, 1100), samples=32, levels=('TF',), hide=('ceiling', 'unit_TF-CINEPOLIS_shell', '_upper'), sun=3),
    'top4': dict(eye=(30, -52, Z4 + 44), at=(29, -1, Z), lens=30, size=(1000, 1100), samples=32, levels=('4F',), hide=('ceiling', 'unit_4F-003_shell'), open=OPEN, sun=3),
}
