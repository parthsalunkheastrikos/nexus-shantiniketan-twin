"""SPAR hypermarket, lower ground. No interior photo exists: a restrained, plausible supermarket plan.
West frontage -> checkouts and trolleys -> produce -> north-south gondola aisles -> chilled wall on the east and south sides."""
from . import paint as P
from .kit import *            # noqa: F401,F403

Z = FLOOR['LG']
U = UNIT['LG-014']
POLY = U['polygon']
GREEN, STEEL, INK, WOOD_ = '#1d6b3a', '#c9cdd0', '#17181a', '#b98f63'
LIFT = (34.5, -10.5, 43.5, -.8)                                    # goods lift drawn on the plan near (39, -5.6): kept clear


def cells():
    S = P.shelf
    return {
        'g1': (S, 256, 160, 'grocery', 4, 11), 'g2': (S, 256, 160, 'grocery', 4, 12), 'g3': (S, 256, 160, 'grocery', 5, 13), 'g4': (S, 256, 160, 'home', 4, 14),
        'wine': (S, 256, 160, 'bottles', 4, 15), 'fridge1': (P.fridge, 256, 192, 1, .75, 5, 4), 'fridge2': (P.fridge, 256, 192, 8, .75, 5, 4),
        'orange': (P.fruit, 96, 96, '#e8761f', '#f3a02c', 1), 'apple': (P.fruit, 96, 96, '#a81f22', '#d8552f', 2), 'lime': (P.fruit, 96, 96, '#5f9a2b', '#9cc344', 3),
        'onion': (P.fruit, 96, 96, '#8a3a4a', '#b8707a', 4, 11), 'potato': (P.fruit, 96, 96, '#b08a55', '#cda874', 5, 10), 'tomato': (P.fruit, 96, 96, '#c8281e', '#e2502f', 6, 10),
        'banana': (P.fruit, 96, 96, '#e6c22e', '#f0d85a', 7, 8), 'leaf': (P.fruit, 96, 96, '#3f7a2a', '#79ad45', 8, 7),
        'bread': (P.fruit, 96, 96, '#b87434', '#dba45e', 9, 6), 'board': (P.board, 96, 128, '#23422e', 3, .25), 'wood': (P.wood, 128, 64),
        'offer': (P.poster, 96, 128, '#f3c52e', '#d8432b', 4, .3), 'tiles': (P.tiles, 128, 128),
    }


def gondola(k):
    """2.5 m double-sided run, 1.75 m high, stocked faces set back under real shelf boards. 60 triangles."""
    m = RB('gondola')
    c = ('g1', 'g2', 'g3', 'g4', 'wine')[k]
    w, h, d = 2.5, 1.78, .46
    m.b(0, 0, 0, w, 2 * d, .14, '#3d4145', skip='B')
    for s in (-1, 1):
        q = [(-w / 2, s * .20, .14), (w / 2, s * .20, .14), (w / 2, s * .20, h - .04), (-w / 2, s * .20, h - .04)]
        q = q if s < 0 else [q[1], q[0], q[3], q[2]]
        m.cq(*[(x, s * (.40 if i < 2 else .30), z) for i, (x, y, z) in enumerate(q)], c)          # face leans back towards the top
        for j in range(1, 4):
            z = .14 + (h - .18) * j / 4 - .035
            y = .41 - .10 * j / 4
            m.b(0, s * (y - .005), z, w, .04, .035, '#e8e9e8', skip='EW')
    m.b(0, 0, h - .04, w, .62, .04, '#e8e9e8', skip='B')
    for s in (-1, 1):
        m.b(s * (w / 2 - .02), 0, .14, .04, .82, h - .20, '#dfe1e1', skip='TB')
    return m


def endcap():
    """Promotion end with a yellow header, 1.0 m wide."""
    m = RB('endcap')
    m.b(0, 0, 0, 1.0, .5, .16, '#3d4145', skip='B')
    m.cb(0, .02, .16, 1.0, .42, 1.35, 'g3', faces='S', side='#dfe1e1', skip='B', u=(0, .45))
    m.cb(0, -.10, 1.55, 1.0, .06, .42, 'offer', faces='S', side='#d8a51f', v=(.1, .5))
    return m


def chiller(k):
    """Upright glass-door chiller, 3 m, back on +y. Glow comes from the painted lit interior."""
    m = RB('chiller')
    m.cb(0, 0, .12, 3.0, .80, 1.95, 'fridge1' if k == 0 else 'fridge2', faces='S', side='#2b2f33', skip='BN')
    m.b(0, .03, 0, 3.0, .74, .12, '#17181a', skip='BN')
    m.b(0, 0, 2.07, 3.0, .82, .28, GREEN if k == 0 else '#33424f', skip='N')
    for i in range(5):
        m.b(-1.5 + i * .75, -.42, .14, .03, .03, 1.9, '#17181a', skip='BTN')
    return m


def freezer():
    """Open island freezer, 2.4 m."""
    m = RB('freezer')
    m.b(0, 0, 0, 2.4, 1.5, .82, '#dfe3e6', skip='BT')
    m.cb(0, 0, .0, 2.3, 1.4, .66, 'g2', faces='T', skip='BNSEW')
    m.b(0, -.02, .15, 2.42, 1.52, .16, GREEN, skip='BT')
    for s in (-1, 1):
        m.b(0, s * .72, .82, 2.4, .06, .04, '#9aa0a4')
        m.b(s * 1.17, 0, .82, .06, 1.38, .04, '#9aa0a4')
    return m


def produce(c1, c2, c3, c4):
    """Tilted timber produce table with four crates each side."""
    m = RB('produce')
    m.cb(0, 0, 0, 2.6, 1.5, .62, 'wood', faces='SN', side=WOOD_, skip='B')
    for s in (-1, 1):
        for i, c in enumerate((c1, c2, c3, c4)):
            x = -.975 + i * .65
            a, b = (x - .31, s * .82, .66), (x + .31, s * .82, .66)
            t0, t1 = (x + .31, s * .08, 1.02), (x - .31, s * .08, 1.02)
            q = (a, b, t0, t1) if s < 0 else (b, a, t1, t0)
            m.cq(*q, c)
            for e in (-.32, .32):
                m.add([(x + e, s * .84, .62), (x + e, s * .84, .74), (x + e, s * .06, 1.10), (x + e, s * .06, .62)], [(0, 1, 2, 3), (3, 2, 1, 0)], 'A', color=WOOD_)
            m.b(x, s * .84, .62, .64, .025, .12, WOOD_, skip='B')
    m.b(0, 0, .62, 2.6, .16, .55, WOOD_, skip='B')
    m.b(0, 0, 1.17, .04, .04, .55, INK, skip='TB')
    m.cb(0, 0, 1.55, .62, .04, .42, 'board', faces='SN', side=INK)
    return m


def checkout():
    """Belt, till and bagging end; customers walk on the +y side."""
    m = RB('checkout')
    m.b(0, 0, 0, 2.9, .62, .86, '#e4e6e5', skip='BT')
    m.b(0, 0, .05, 2.92, .64, .16, GREEN, skip='BT')
    m.b(-.45, 0, .86, 1.9, .58, .03, '#1d1e20', skip='B')
    m.b(1.0, 0, .84, .9, .60, .03, '#b9bec1', skip='B')
    m.b(.62, -.34, .86, .10, .10, .42, INK, skip='B')
    m.cb(.62, -.40, 1.26, .36, .05, .26, 'board', faces='N', side=INK)
    m.b(.25, -.62, 0, .5, .5, .75, '#3d4145', skip='B')
    m.b(-1.2, .38, 0, .05, .05, 2.25, '#9aa0a4', skip='B')
    m.glow(-1.2, .38, 2.25, .30, .10, .30, 'shop')
    m.b(-1.2, .38, 2.21, .34, .14, .04, GREEN)
    for i in range(3):
        m.b(-1.62, -.12 + i * .02, .30 + i * .34, .30, .42, .26, ('#c8352b', '#e6b325', '#2f6fb0')[i], skip='B')
    m.b(-1.62, 0, 0, .34, .56, .30, '#5a5f64', skip='B')
    return m


def trolley():
    m = RB('trolley')
    c = '#aeb4b8'
    for i in range(4):
        y = i * .28
        m.add([(-.24, y - .35, .55), (.24, y - .35, .55), (.29, y - .40, .98), (-.29, y - .40, .98)], [(0, 1, 2, 3), (3, 2, 1, 0)], 'A', color=c)
        for s in (-1, 1):
            m.rod((s * .24, y - .34, .55), (s * .28, y + .45, .60), .02, c)
            m.rod((s * .29, y - .40, .98), (s * .29, y + .48, 1.02), .025, c)
            m.rod((s * .24, y - .30, .55), (s * .24, y - .32, .06), .025, '#5a5f64')
        m.rod((-.29, y + .50, 1.03), (.29, y + .50, 1.03), .04, GREEN)
    return m


def build():
    R = Room('room_LG-014_spar', cells(), 1024, 1.3)
    z = Z + UP
    cols = columns_in('LG', POLY)
    m = RB()
    used = []

    def ok(x, y, w, d, rz, gap=.0, clear=.08):
        if not fits(x, y, w, d, rz, POLY, clear, cols + used + [LIFT], gap):
            return False
        s, c = abs(math.sin(rz)), abs(math.cos(rz))
        W, D = w * c + d * s, w * s + d * c
        used.append((x - W / 2, y - D / 2, x + W / 2, y + D / 2))
        return True

    # checkouts along the west front, 4.6 m inside the shopfront; entry gate at the north end
    for i in range(8):
        y = -15.0 + i * 1.95
        if ok(-10.8, y, 3.3, 1.0, 0):
            m.stamp(piece('co', checkout), -10.8, y - .1, z)
    for i, y in enumerate((1.2, 2.3)):
        m.b(-12.4, y, z, .9, .05, 1.0, STEEL, skip='B')
        m.glow(-12.4, y, z + 1.0, .9, .055, .02, 'cool', skip='B')
    used.append((-14.5, .4, -8.0, 3.4))
    for i in range(3):
        if ok(-15.8, -4.0 - i * .75, 1.4, .62, 0, clear=.05):
            m.stamp(piece('tr', trolley), -15.8, -4.0 - i * .75, z, PI / 2)
    # produce market in front of the entry
    crates = (('orange', 'apple', 'lime', 'banana'), ('tomato', 'onion', 'potato', 'leaf'), ('leaf', 'lime', 'tomato', 'apple'), ('banana', 'potato', 'orange', 'onion'))
    k = 0
    for x in (-4.4, .2):
        for y in (1.6, -1.6, -4.8):
            if ok(x, y, 2.8, 1.8, 0, .2):
                m.stamp(piece(('pr', k % 4), lambda: produce(*crates[k % 4])), x, y, z)
                k += 1
    # bakery and fresh counter on the north wall (n = 3.82)
    for i in range(4):
        x = 5.4 + i * 3.1
        if ok(x, 2.0, 3.0, .9, 0):
            m.cb(x, 2.0, z, 2.95, .85, .95, 'wood', faces='S', side=WOOD_, skip='B')
            m.cb(x, 2.0, z + .95, 2.95, .85, .05, 'bread', faces='T', side='#e6dccb')
            m.cb(x, 3.60, z + 1.0, 2.95, .10, 1.4, 'wine' if i > 1 else 'bread', faces='S', side=WOOD_)
            m.cb(x, 3.52, z + 2.5, 2.95, .10, .45, 'board', faces='S', side=INK, v=(.4, .9))
    used.append((3.6, 2.4, 16.6, 3.8))
    # chilled wall: along the inside of the outer walls, backs to the wall
    cold = [[], []]
    P_ = ccw(POLY)
    for i in range(len(P_)):
        a, b = np.array(P_[i]), np.array(P_[(i + 1) % len(P_)])
        l = np.linalg.norm(b - a)
        d = (b - a) / l
        nr = np.array([-d[1], d[0]])
        mid = (a + b) / 2
        if l < 6.2 or not (mid[0] > 40 or mid[1] < -36):
            continue
        n = int((l - .6) / 3.02)
        for j in range(n):
            c = a + d * (l * (j + .5) / n) + nr * .56
            rz = math.atan2(-d[1], -d[0])
            if ok(c[0], c[1], 2.9, .78, rz, 0, .06):
                cold[0 if (j // 3) % 2 == 0 else 1].append((c[0], c[1], z, rz))
    # freezers in front of the east wall
    fr = []
    for i in range(7):
        y = -31 + i * 3.0
        if ok(43.6, y, 1.6, 2.5, 0, .5):
            fr.append((43.6, y, z, PI / 2))
    for i in range(5):
        if ok(33.0 + i * 2.6 if i < 4 else 30.4, -40.2, 2.5, 1.6, 0, .4):
            fr.append((33.0 + i * 2.6 if i < 4 else 30.4, -40.2, z, 0))
    # gondola aisles run north-south; 2.35 m between runs, cross aisle at n = -17
    gon, caps, tops = [[] for _ in range(5)], [], []
    r = rnd('spar')
    for a, x in enumerate(np.arange(5.2, 41.5, 3.25)):
        kind = [0, 1, 2, 0, 3, 1, 2, 4, 0, 3, 1, 2][a % 12]
        for y0, n in ((-34.6, 6), (-15.4, 6), (6.6, 6)):
            run = []
            for j in range(n):
                y = y0 + (j + .5) * 2.52
                if ok(x, y, .92, 2.46, 0, .02, 1.5):
                    gon[kind if r.random() < .8 else (kind + 1) % 4].append((x, y, z, PI / 2))
                    run.append(y)
            if len(run) >= 3 and max(np.diff(run)) < 2.6:
                for y, rz in ((run[0] - 1.54, 0), (run[-1] + 1.54, PI)):
                    if ok(x, y, 1.0, .5, 0, 0, .8):
                        caps.append((x, y, z, rz))
                tops.append((x, (run[0] + run[-1]) / 2, a))
    # aisle boards: green header without text, numbers belong to the app
    for x, y, a in tops:
        m.cb(x + 1.62, y, z + 2.72, 1.3, .05, .42, 'board', faces='SN', side=GREEN, v=(.45, .9))
        m.b(x + 1.62, y, z + 3.14, 1.36, .07, .05, GREEN)
        for s in (-.5, .5):
            m.b(x + 1.62 + s, y, z + 3.19, .012, .012, .64, INK, skip='TB')
    # pallets and tasting stand in the open middle
    for x, y, c in ((-4.2, -9.0, 'g1'), (-1.4, -9.0, 'g2'), (-4.2, -12.4, 'wine'), (-1.4, -12.4, 'g4')):
        if ok(x, y, 1.3, 1.1, 0, .2):
            m.cb(x, y, z, 1.25, 1.05, .14, 'wood', faces='SN', side=WOOD_, skip='B')
            m.cb(x, y, z + .14, 1.15, .95, 1.0, c, faces='SNEW', side='#e8e2d4', skip='B', u=(0, .5), v=(0, .5))
            m.cb(x, y, z + 1.45, .5, .03, .5, 'offer', faces='SN', side=INK)
            m.b(x, y, z + 1.14, .03, .03, .32, INK, skip='TB')
    R.node('unit_LG-014_dress', m, dict(unit='LG-014'))
    for i, g in enumerate(gon):
        R.inst(f'inst_gondola_{"abcde"[i]}', piece(('go', i), lambda: gondola(i)), g)
    R.inst('inst_endcap', endcap(), caps)
    R.inst('inst_chiller_a', chiller(0), cold[0])
    R.inst('inst_chiller_b', chiller(1), cold[1])
    R.inst('inst_freezer', freezer(), fr)
    print('gondolas', [len(g) for g in gon], 'chillers', len(cold[0]) + len(cold[1]), 'freezers', len(fr))
    return R


FILL = [(-8, -7, Z + 3.7, 16, 18, 1300), (14, -8, Z + 3.7, 24, 20, 2000), (36, -14, Z + 3.7, 20, 34, 2600), (20, -30, Z + 3.7, 22, 14, 1300)]
VIEWS = {
    'entry': dict(eye=(-15.6, 2.4, Z + 1.7), at=(6, -7.5, Z + 1.1), lens=20, size=(1000, 600), samples=40, levels=('LG',), lamps=FILL, exposure=.45),
    'aisle': dict(eye=(16.4, -15.8, Z + 1.65), at=(20.5, 4, Z + 1.2), lens=20, size=(1000, 600), samples=40, levels=('LG',), lamps=FILL, exposure=.45),
    'top': dict(eye=(16, -66, Z + 58), at=(16, -12, Z), lens=34, size=(1100, 900), samples=32, levels=('LG',), hide=('ceiling', 'unit_LG-014_shell'), sun=3),
}
