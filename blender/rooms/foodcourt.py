"""Pixels food court, third floor (int22, int23, int24, official interior-4, Food-After).

Split with the shell (lib/levels.py): the shell owns floors, steps, rails, corner planter, the front till counter and name
fascia of each stall, the hall's dark soffit and the kiosks. This file adds seating, stall interiors, menu boards, the tall
lit panels over the raised stalls, hall columns, services over the seating and the raised-court ceiling."""
import json
import os
from . import paint as P
from .kit import *            # noqa: F401,F403

Z = FLOOR['TF']
RAISE = 1.65
CREAM, WHITE_, BLACK = '#e6dfcf', '#eceae5', '#1d1e20'
# counter wall tile, lit panel, menu board; colours follow int24 and int23, no logos
STALL = {
    'TF-KT1':   ('subway', 'f_blue', 'menu_w'), 'TF-KT2-3': ('subway', 'f_red', 'menu_r'), 'TF-KT7-8': ('brick', 'f_brown', 'menu_k'),
    'TF-KT9':   ('subway', 'f_teal', 'menu_k'), 'TF-KT10': ('brick', 'f_dark', 'menu_k'), 'TF-KT11': ('brick', 'f_petals', 'menu_r'),
    'TF-KT12':  ('subway', 'f_orange', 'menu_w'), 'TF-KT13': ('subway', 'f_cubes', 'menu_w'), 'TF-KT14': ('slate', 'f_black', 'menu_k'),
    'TF-KT15':  ('slate', 'f_purple', 'menu_k'), 'TF-KT16': ('slate', 'f_petals', 'menu_k'), 'TF-KT17': ('subway', 'f_violet', 'menu_k'),
}
CLOSED = {'TF-KT4', 'TF-KT5', 'TF-KT6'}


def cells():
    F = P.fascia
    return {
        'f_orange': (F, 256, 112, '#f4681c', '#d9440e', 'sun', .8), 'f_cubes': (P.cubes, 256, 112), 'f_black': (F, 256, 112, '#17171b', '#101013', 'plain', .5),
        'f_purple': (F, 256, 112, '#1d1824', '#3b1650', 'plain', .6), 'f_petals': (F, 256, 112, '#451b45', '#2f1335', 'petals', .55),
        'f_violet': (F, 256, 112, '#5a2f9a', '#40207a', 'sun', .7), 'f_blue': (F, 128, 64, '#1c5f9e', '#164a80', 'plain', .7), 'f_red': (F, 128, 64, '#b01a20', '#8a1216', 'plain', .7),
        'f_brown': (F, 128, 64, '#7a4022', '#54290f', 'plain', .6), 'f_teal': (F, 128, 64, '#1f6b62', '#154a44', 'plain', .6), 'f_dark': (F, 128, 64, '#24211f', '#171514', 'plain', .4),
        'menu_k': (P.menu, 384, 96, '#16171a', '#f0a63a', 1), 'menu_w': (P.menu, 384, 96, '#efe9dc', '#c8352b', 3), 'menu_r': (P.menu, 384, 96, '#7a1a1c', '#ffd04a', 5),
        'subway': (P.tiles, 128, 128), 'slate': (P.tiles, 128, 128, '#7b8488', '#5c6468', 5, 3, 4, False), 'brick': (P.brick, 128, 128, '#8a5238', '#6a5a4e', 10, 5),
        'equip': (P.equipment, 256, 96), 'equip2': (P.equipment, 256, 96, 2), 'fridge': (P.fridge, 96, 160), 'mosaic': (P.mosaic, 512, 96),
        'tv': (P.poster, 128, 80, '#12304f', '#e07a3a', 3, .9), 'wood': (P.wood, 128, 64),
    }


def back_wall(m, w, y, h, cell, x0=.0):
    """Tiled wall facing the customer, texture kept at about 1.5 m per repeat."""
    n = max(1, round(w / 1.5))
    k = max(1, round(h / 1.5))
    for i in range(n):
        for j in range(k):
            a, b, z0, z1 = x0 + w * i / n, x0 + w * (i + 1) / n, h * j / k, h * (j + 1) / k
            m.cq((a, y, z0), (b, y, z0), (b, y, z1), (a, y, z1), cell)


def stall(u, a, b, raised, seed):
    """Everything behind the till counter, in the frame of the frontage (x along, y inwards, floor at 0)."""
    poly = u['polygon']
    o, w, rz = frame(a, b, poly)
    R = rotz(rz)
    deep = lambda y: all(in_poly((R @ np.array([x, y, 0]))[:2] + o, poly) for x in np.linspace(.12, w - .12, 7))
    d = 1.6
    while d < 3.4 and deep(d + .30):
        d += .1
    tile, panel, menu = STALL[u['id']]
    r = rnd(u['id'], seed)
    m = RB()
    h = 2.95 if raised else 2.88
    back_wall(m, w - .24, d, h, tile, .12)
    if raised:                                                     # the shell's side walls stop at 1.35 m here
        for x, s in ((.10, 1), (w - .10, -1)):
            q = [(x, .8, 0), (x, d, 0), (x, d, h), (x, .8, h)]
            m.cq(*(q if s < 0 else q[::-1]), tile, u=(0, 1), v=(0, 1))
    # back line: steel cabinets, equipment, drinks fridge at one end
    fx = .55 if r.random() < .5 else w - .55
    x0, x1 = (.95, w - .2) if fx < 1 else (.2, w - .95)
    m.b((x0 + x1) / 2, d - .34, 0, x1 - x0, .62, .88, '#9da2a5', skip='BN')
    m.b((x0 + x1) / 2, d - .34, .88, x1 - x0, .66, .04, '#c9cdd0', skip='N')
    n = max(1, round((x1 - x0) / 1.9))
    for i in range(n):
        k = (x1 - x0) / n
        m.cb(x0 + (i + .5) * k, d - .24, .92, k * .94, .40, .58, 'equip' if (i + seed) % 2 else 'equip2', side='#a9adb0', skip='NB')
    m.cb(fx, d - .36, 0, .68, .64, 1.92, 'fridge', side='#1b1c1f', skip='NB')
    # menu screens in a row on a dark carrier
    mw = min(w - .5, 4.8)
    q = max(1, round(mw / 2.6))
    m.b(w / 2, d - .56, 1.60, mw + .08, .05, .70, '#121315')
    for i in range(q):
        a0, a1 = w / 2 - mw / 2 + mw * i / q, w / 2 - mw / 2 + mw * (i + 1) / q
        m.cq((a0, d - .595, 1.63), (a1, d - .595, 1.63), (a1, d - .595, 2.27), (a0, d - .595, 2.27), menu)
    for s in (-1, 1):
        m.b(w / 2 + s * mw * .4, d - .56, 2.30, .03, .03, h - 2.30, '#121315', skip='TB')
    # warm heat lamps and trays at the pass
    for i in range(max(2, int(w / 1.5))):
        x = (i + .5) * w / max(2, int(w / 1.5))
        m.cyl(x, .95, 1.72, .11, .13, 'A', n=8, r2=.03, color='#26272a', caps='')
        m.glow(x, .95, 1.715, .11, .11, .01, 'warm', skip='T')
        m.b(x, .95, 1.85, .012, .012, h - 1.85, '#26272a', skip='TB')
    m.b(.62, .30, 1.105, .42, .30, .10, r.choice(('#8a2a22', '#3a3b40', '#6b4a33')), skip='B')
    m.b(w - .6, .30, 1.105, .36, .30, .16, '#d9d4c8', skip='B')
    if raised:
        lit_panel(m, 0, w, .27, 2.93, 5.30, panel)
    else:                                                          # lit band between the shell's fascia and the dark hall soffit
        lit_panel(m, 0, w, .02, 3.03, 3.64, panel, posts=False)
    out = RB()
    out.stamp(m, o[0], o[1], Z + (RAISE if raised else 0) + UP, rz)
    return out


def lit_panel(m, x0, x1, y, z0, z1, cell, posts=True):
    """Sign box with an empty lit face, cool line below, steel posts at both ends (int24)."""
    w = x1 - x0
    m.cb((x0 + x1) / 2, y + .06, z0, w - (.24 if posts else .04), .12, z1 - z0, cell, side='#1a1b1e', skip='N')
    m.glow((x0 + x1) / 2, y - .01, z0 - .025, w - .3, .05, .02, 'cool', skip='TN')
    if posts:
        for x in (x0 + .06, x1 - .06):
            m.b(x, y + .05, 0, .12, .16, z1, '#a4a8ab', skip='B')


def hall(m, tables, chairs):
    """Dining hall inside the Pixels polygon."""
    u = UNIT['TF-006']
    poly = u['polygon']
    z = Z + UP
    cols = [(-33.6, 25.9), (-16.8, 25.9), (-25.2, 15.0)]           # drawn as light squares on the plan
    for x, y in cols:
        m.b(x, y, z, .92, .92, 3.66, WHITE_, skip='BT')
        m.b(x, y, z, .95, .95, .10, '#8d8f90', skip='BT')
        m.b(x, y, z + 3.14, 1.55, 1.55, .50, '#2b2d30')
        for sx, sy in ((0, -1), (0, 1), (-1, 0), (1, 0)):
            m.glow(x + sx * .62, y + sy * .62, z + 3.125, .12, .12, .012, 'warm', skip='T')
    for x, y, rz in ((-33.6, 25.9, PI / 2), (-16.8, 25.9, -PI / 2), (-25.2, 15.0, 0)):       # screens hung beside the columns (int23)
        t = RB()
        t.cb(0, -.62, 2.35, 1.25, .06, .72, 'tv', side='#0f1012')
        t.b(0, -.60, 3.07, .04, .04, .10, '#0f1012', skip='TB')
        m.stamp(t, x, y, z, rz)
    # raised platform with its own table under a white raft (interior-4; "raised platform" on the plan)
    px, py = -25.2, 7.4
    m.b(px, py, z, 3.4, 3.4, .15, '#dedcd6', skip='B')
    m.b(px, py, z + .15, 2.9, 2.9, .15, '#f1efea', skip='B')
    m.b(px, py, z + 2.72, 3.2, 3.2, .16, '#f1efea')
    m.glow(px, py, z + 2.70, .5, .5, .015, 'warm', skip='T')
    for s in (-1, 1):
        for t in (-1, 1):
            m.b(px + s * 1.3, py + t * 1.3, z + 2.88, .02, .02, .78, '#2b2d30', skip='TB')
    tables.append((px, py, z + .30, 0))
    around(chairs[0], px, py, z + .30)
    # coloured pin wall on the west side
    x = -38.79
    for i in range(3):
        a, b = 33.2 - i * 4.4, 33.2 - (i + 1) * 4.4
        m.cq((x, b, z + .95), (x, a, z + .95), (x, a, z + 2.45), (x, b, z + 2.45), 'mosaic', u=(0, .55))
    m.b(x + .02, 26.6, z, .06, 13.4, .92, '#4a3a30', skip='WB')
    # tray stations
    st = [(-36.6, 21.0, 0), (-13.0, 23.6, PI / 2), (-29.4, 32.6, 0), (-19.4, 32.6, 0)]
    for sx, sy, rz in st:
        t = RB()
        t.b(0, 0, 0, 1.3, .55, 1.12, '#3a322c', skip='B')
        t.cb(0, 0, 1.12, 1.36, .61, .04, 'wood', faces='T', side='#b8946c')
        for i in (-1, 0, 1):
            t.b(i * .4, -.281, .74, .28, .01, .16, '#0f1012', skip='N')
        m.stamp(t, sx, sy, z, rz)
    # seating grid, clear of columns, kiosks, counters (2.7 m) and the passage edges
    kiosks = [(-14.42, 9.39, -12.47, 18.94)]
    avoid = [(x - .5, y - .5, x + .5, y + .5) for x, y in cols] + kiosks + [(px - 1.75, py - 1.75, px + 1.75, py + 1.75)]
    avoid += [(sx - .8, sy - .8, sx + .8, sy + .8) for sx, sy, _ in st] + [(-39, 32.7, -11, 36), (-33.4, 3.7, -30.8, 19.1), (-39, 18.9, -33.2, 21.0)]
    n = 0
    j = 0
    y = 5.2
    while y < 32.4:
        x = -37.4 + (.0 if j % 2 else .35)
        while x < -12:
            if fits(x, y, 1.75, 1.75, 0, poly, .30, avoid, .12):
                tables.append((x, y, z, 0))
                r = rnd('hall', n)
                turn = r.uniform(-.05, .05)
                around(chairs[0 if r.random() < .72 else 1], x, y, z, 4, .62, turn)
                n += 1
            x += 2.32
        y += 2.18
        j += 1
    return n


def court(m, tables, chairs):
    """Tables at the exact places drawn on the plan (red diamonds), raised part and mall-level part."""
    pts = json.load(open(os.path.join(HERE, 'plan_data.json')))['tables_TF']
    cols = columns_in('TF', AREA['TF-SEAT-E']['polygon']) + columns_in('TF', AREA['TF-SEAT-W']['polygon'])
    k = 0
    for aid, dz in (('TF-SEAT-W', RAISE), ('TF-SEAT-E', 0)):
        poly = AREA[aid]['polygon']
        z = Z + dz + .006
        for x, y in pts:
            if not in_poly((x, y), poly):
                continue
            tables.append((x, y, z, 0))
            r = rnd('court', k)
            sp = []
            around(sp, x, y, z, 4, .60, r.uniform(-.06, .06))
            sp = [c for c in sp if fits(c[0], c[1], .46, .50, c[3], poly, .10, cols, .02)]
            if len(sp) == 4 and k % 3 == 1:
                sp = sp[1::2]
            for c in sp:                                           # black and white chairs mixed, as photographed
                chairs[1 if r.random() < .42 else 0].append(c)
            k += 1
    # banquettes with oval tables along the counters (TA on the plan)
    z = Z + RAISE + .006
    yb = -20.25
    for a, b, xs in ((-48.4, -44.9, (-47.6, -45.8)), (-43.1, -32.8, (-42.3, -40.5, -38.75, -37.35, -35.5, -33.8)), (-31.1, -25.75, (-30.3, -28.5, -26.6))):
        L, c = b - a, (a + b) / 2
        m.b(c, yb - .02, z, L, .62, .44, CREAM, skip='B')
        m.b(c, yb - .30, z + .44, L, .16, .56, CREAM, skip='B')
        m.b(c, yb - .02, z, L + .02, .56, .07, '#2b2724', skip='BT')
        for i in range(1, max(2, int(L / 1.2))):
            m.b(a + i * L / max(2, int(L / 1.2)), yb - .215, z + .46, .012, .012, .52, '#b9b09c', skip='BTN')
        for x in xs:
            m.lathe([(.36, .71), (.40, .725), (.36, .74), (0, .74)], 'A', n=14, x=x, y=yb + .62, z=z, color='#e9e2d3')
            m.cyl(x, yb + .62, z, .035, .71, 'A', n=6, color='#8d9196', caps='')
            m.cyl(x, yb + .62, z, .22, .02, 'A', n=10, color='#8d9196', caps='T')
            chairs[1].append((x, yb + 1.18, z, PI))
    # high table round the column by the escalators, round stools as on the plan
    cx, cy, z = -16.81, -6.52, Z + .006
    for x, y, w, d in ((0, -.74, 1.98, .50), (0, .74, 1.98, .50), (-.74, 0, .50, .98), (.74, 0, .50, .98)):
        m.cb(cx + x, cy + y, z + 1.02, w, d, .05, 'wood', faces='T', side='#b8946c')
    for sx in (-1, 1):
        for sy in (-1, 1):
            m.b(cx + sx * .9, cy + sy * .9, z, .06, .06, 1.02, '#26272a', skip='TB')
    s = piece('stool', lambda: stool('#6b4a33', .76, 'A'))
    for x, y in ((-.45, 1.25), (.45, 1.25), (1.25, .55), (1.25, 0), (1.25, -.55), (-.45, -1.25), (.45, -1.25)):
        m.stamp(s, cx + x, cy + y, z)


def pendant(m, x, y, z, drop, r=.055, h=.26):
    """Black cylinder spot on a thin rod; z = soffit."""
    m.b(x, y, z - drop, .014, .014, drop, '#111214', skip='TB')
    m.cyl(x, y, z - drop - h, r, h, 'A', n=8, color='#17181a', caps='T')
    q = [(x + r * .8 * math.cos(a), y + r * .8 * math.sin(a)) for a in np.linspace(0, 2 * PI, 7)[:-1]]
    zb = z - drop - h - .022                                       # the lens stands proud, so it glows from the side too
    m.add([(*p, zb) for p in q] + [(*p, zb + .024) for p in q], [(5, 4, 3, 2, 1, 0)] + [(i, (i + 1) % 6, (i + 1) % 6 + 6, i + 6) for i in range(6)], 'A',
          uvs=[RB.atlas.uv('warm', .5, .5)] * 30, raw=True)


def ceilings():
    """Dark services over the mall-level seats, and the high ceiling of the raised court. Separate node: hide it with the shell's ceilings."""
    m = RB('ceiling')
    dark, mid = '#24262a', '#35383d'
    # 1 mall-level seating (int22): the shell's white soffit is at 3.0 m, so everything hangs just below it
    x0, x1, y0, y1, z = -25.2, -12.75, -19.8, -4.05, Z + 2.975
    m.add([(x0, y0, z), (x0, y1, z), (x1, y1, z), (x1, y0, z)], [(0, 1, 2, 3)], 'A', color=dark)
    m.sweep([(0, 0), (0, -.13), (.05, -.13), (.05, 0)], [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], 'A', closed=True, color='#e9e7e2', z=z)
    m.sweep([(-.001, -.13), (-.001, 0)], [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], 'A', closed=True, color=dark, z=z)
    for i in range(7):                                             # cable trays and conduits
        y = y0 + 1.1 + i * 2.25
        m.b((x0 + x1) / 2, y, z - .07, x1 - x0 - .3, .10 if i % 2 else .04, .03, mid)
    for i in range(6):
        x = x0 + 1.0 + i * 2.05
        m.b(x, (y0 + y1) / 2, z - .105, .035, y1 - y0 - .3, .03, mid)
    for y in (y0 + 2.6, y1 - 2.9):                                 # duct with a flat grille
        m.b((x0 + x1) / 2 - 1, y, z - .20, 5.4, .62, .19, '#3a3e43')
        m.b((x0 + x1) / 2 + .4, y, z - .215, 1.4, .42, .015, '#7f8488', skip='T')
    for x in (x0 + 3.05, x1 - 3.2):                                # sprinkler mains
        m.tube([(x, y0 + .2, z - .10), (x, y1 - .2, z - .10)], .028, 'A', n=6, color='#a5251f')
    for i in range(5):
        for j in range(6):
            pendant(m, x0 + 1.5 + i * 2.35, y0 + 1.5 + j * 2.5, z, .10, .05, .17)
    # hall (int23): black cable ladders in two directions under the shell's soffit, white rafts with round lamps, red mains
    hz = Z + 3.0
    hp = UNIT['TF-006']['polygon']
    for i in range(12):
        y = 4.6 + i * 2.55
        a, b = (-32.9 if y < 19.3 else -38.5), (-12.9 if y < 21 else -11.7)
        for o in (-.13, .13):
            m.b((a + b) / 2, y + o, hz + .12, b - a, .025, .05, '#17181b')
        for q in range(int((b - a) / 1.4)):
            m.b(a + .7 + q * 1.4, y, hz + .13, .03, .26, .025, '#17181b', skip='NSB')
    for x in (-36.9, -31.6, -28.9, -21.4, -18.6, -13.3):
        y0h, y1h = (19.4 if x < -33 else 4.2), 34.9
        m.b(x, (y0h + y1h) / 2, hz + .19, .09, y1h - y0h, .05, '#1b1c1f')
    for x in (-34.9, -23.1):
        m.tube([(x, 19.6 if x < -33 else 4.2, hz + .30), (x, 34.9, hz + .30)], .035, 'A', n=6, color='#a5251f')
    for x, y in ((-30.6, 20.6), (-21.2, 20.6), (-30.6, 30.4), (-21.2, 30.4), (-21.2, 9.8)):
        m.b(x, y, hz + .02, 2.6, 1.7, .10, '#e9e7e2')
        m.lathe([(.0, -.10), (.34, -.10), (.36, .02)], 'A', n=16, x=x, y=y, z=hz, color='#e9e7e2', smooth=False)
        m.poly([(x + .31 * math.cos(a), y + .31 * math.sin(a), hz - .105) for a in np.linspace(0, -2 * PI, 17)[:-1]], 'A', uvs=[RB.atlas.uv('warm', .5, .5)] * 16, raw=True)
    # 2 raised court (int24): aubergine-grey ceiling, round diffusers, long rods, about 5.7 m above the floor
    zc = Z + RAISE + 5.72
    poly = [(-49.95, -23.55), (-25.8, -23.55), (-25.8, -10.45), (-31.1, -10.45), (-31.1, -9.65), (-49.95, -9.65)]
    m.floorpoly(poly, zc, '#2c2a33', down=True)
    m.floorpoly(poly, zc + .10, '#2c2a33')
    m.wall(poly, zc, zc + .10, 'A', closed=True, color='#2c2a33')
    k = 0
    for i in range(10):
        for j in range(5):
            x, y = -48.7 + i * 2.45 + (1.2 if j % 2 else 0), -22.2 + j * 2.75
            if not in_poly((x, y), poly) or edge_dist((x, y), poly) < .35:
                continue
            pendant(m, x, y, zc, 1.0 + .45 * ((i * 3 + j) % 3), .055, .28)
            if k % 2:
                m.lathe([(.10, -.015), (.22, -.05), (.26, -.012)], 'A', n=12, x=x + 1.15, y=y + .4, z=zc, color='#4a4852', flip=True)
            k += 1
    return m


def build():
    R = Room('room_TF-006_foodcourt', cells(), 1024, 1.7)
    tables, chairs = [], ([], [])
    m = RB()
    n = hall(m, tables, chairs)
    R.node('unit_TF-006_dress', m, dict(unit='TF-006'))
    c = RB()
    court(c, tables, chairs)
    R.node('area_TF-SEAT_dress', c, dict(areas=['TF-SEAT-W', 'TF-SEAT-E']))
    for uid in STALL:
        u = UNIT[uid]
        raised = uid in ('TF-KT12', 'TF-KT13', 'TF-KT14', 'TF-KT15', 'TF-KT16', 'TF-KT17')
        E = sorted(u['frontage'], key=lambda e: -math.dist(*e))
        if uid == 'TF-KT16':                                       # corner unit: fit out the south front, open the east side
            E = [e for e in E if abs(e[0][1] - e[1][1]) < .1]
        s = stall(u, *E[0], raised, 1)
        R.node(f'unit_{uid}_dress', s, dict(unit=uid))
    # panels facing east over KT16 and KT17, flush with the edge of the double height
    w = RB()
    for a, b, cell in ((-17.30, -23.0, 'f_petals'), (-11.95, -17.25, 'f_violet')):
        t = RB()
        lit_panel(t, 0, a - b, 0, 2.95, 5.30, cell, posts=False)
        w.stamp(t, -50.02, b, Z + RAISE, PI / 2)
    c.stamp(w)
    for a, b in ((-25.2, -21.08), (-21.08, -16.81), (-16.81, -11.31)):         # closed stalls: dark, unlit band
        m.b((a + b) / 2, 35.22, Z + 3.03, b - a - .04, .12, .61, '#2a2b2e')
    R.inst('inst_chair_white', sled_chair('#efede8'), chairs[0])
    R.inst('inst_chair_black', sled_chair('#1f2022'), chairs[1])
    R.inst('inst_table', table_top(), tables)
    R.node('room_TF-006_ceiling', ceilings(), dict(role='ceiling'))
    print('hall tables', n, 'chairs', len(chairs[0]) + len(chairs[1]), 'tables', len(tables))
    return R


FILL = [(-18, -11, Z + 2.9, 11, 14, 420), (-24, 0, Z + 2.9, 30, 5, 380), (-9.9, -4, Z + 2.9, 3, 26, 160), (-25, 20, Z + 2.95, 22, 26, 1900), (-38, -17, Z + 7.0, 20, 11, 1100)]
VIEWS = {   # solved from the plan: columns (int22) and stall piers (int24, moved 0.6 m out from under the shell's 4F slab)
    'int22': dict(eye=(-9.93, .22, Z + 1.5), yaw=223.1, lens=20, shift=-.028, size=(968, 544), samples=40, levels=('TF', '4F'), lamps=FILL, exposure=.6, photo='interior/int22_foodcourt_after.png'),
    'int24': dict(eye=(-28.6, -10.6, Z + RAISE + 1.5), yaw=229, lens=22.4, shift=.046, size=(960, 720), samples=40, levels=('TF', '4F'), lamps=FILL, exposure=.6, photo='interior/int24_foodcourt_counters.jpg'),
    'int23': dict(eye=(-13.2, 5.0, Z + 1.55), yaw=131, lens=21, size=(935, 500), samples=40, levels=('TF', '4F'), open=[('TF', UNIT['TF-006']['polygon'])], lamps=FILL, exposure=.6, photo='interior/int23_foodcourt_forum_era.png'),
    'top': dict(eye=(-28, -36, Z + 46), at=(-31, 6, Z), lens=30, size=(1200, 1000), samples=32, levels=('TF',), hide=('ceiling',), sun=3),
}
