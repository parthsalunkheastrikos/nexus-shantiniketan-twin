"""Crossword book shop, fourth floor. No interior photo exists. The plan shows reading steps with two armchairs near (-59.5, -17.3)
and the escalator from the food court landing at (-59, -10.5); both are kept."""
from . import paint as P
from .kit import *            # noqa: F401,F403

Z = FLOOR['4F']
U = UNIT['4F-405']
POLY = U['polygon']
OAK, INK, RED, CREAM = '#a9794c', '#1b1c1f', '#8a2a22', '#efe6d4'


def cells():
    S = P.shelf
    return {'b1': (S, 256, 160, 'books', 5, 1, '#8a6a4a', '#a9794c'), 'b2': (S, 256, 160, 'books', 5, 2, '#8a6a4a', '#a9794c'), 'b3': (S, 256, 160, 'books', 5, 3, '#8a6a4a', '#a9794c'),
            'low': (S, 256, 96, 'books', 3, 4, '#8a6a4a', '#a9794c'), 'toys': (S, 192, 96, 'toys', 3, 5, '#8a6a4a', '#a9794c'), 'gift': (S, 192, 96, 'home', 3, 6, '#8a6a4a', '#a9794c'),
            'wood': (P.wood, 128, 64), 'cov1': (P.poster, 64, 96, '#1f4a6b', '#d9a93a', 1, 0), 'cov2': (P.poster, 64, 96, '#8a2a22', '#22262c', 2, 0), 'cov3': (P.poster, 64, 96, '#2f6b4a', '#e9e2d2', 3, 0),
            'cov4': (P.poster, 64, 96, '#e0b04a', '#5a3a6b', 4, 0), 'rug': (P.carpet, 96, 96, 8, '#3f6f74', ('#efe6d4', '#d9a93a', '#c9622f')), 'head': (P.fascia, 128, 32, '#7a2620', '#5a1a16', 'plain', .4)}


def tall(k):
    m = RB('tall')
    m.cb(0, 0, .10, 1.18, .32, 2.10, f'b{k + 1}', faces='S', side=OAK, skip='BN')
    for s in (-1, 1):
        m.b(s * .60, -.01, 0, .04, .36, 2.28, OAK, skip='BN')
    m.b(0, 0, 0, 1.2, .30, .10, INK, skip='BN')
    m.cb(0, -.02, 2.20, 1.24, .36, .22, 'head', faces='S', side=RED, skip='N')
    m.glow(0, -.215, 2.185, 1.1, .03, .012, 'shop', skip='T')
    return m


def low(k, w=2.4):
    m = RB('low')
    m.cb(0, 0, .10, w, .74, 1.12, ('low', 'toys', 'gift')[k], faces='SN', side=OAK, skip='B')
    m.b(0, 0, 0, w - .06, .68, .10, INK, skip='B')
    m.cb(0, 0, 1.22, w + .06, .80, .04, 'wood', faces='T', side=OAK)
    for i in range(6):
        x = -w / 2 + .25 + i * (w - .5) / 5
        m.cb(x, 0, 1.262, .17, .03, .25, f'cov{(i + k) % 4 + 1}', faces='SN', side=CREAM, rz=.15 * (-1) ** i)
    return m


def island(k):
    """Front table with stacks of new titles."""
    m = RB('island')
    m.cb(0, 0, .70, 1.5, 1.0, .05, 'wood', faces='T', side=OAK)
    m.b(0, 0, .0, 1.2, .7, .70, OAK, skip='BT')
    r = rnd('isl', k)
    for i in range(5):
        for j in range(3):
            h = r.uniform(.05, .22)
            c = ('#1f4a6b', '#a8322a', '#2f6b4a', '#d9a93a', '#5a3a6b', '#e9e2d2')[r.randrange(6)]
            m.cb(-.58 + i * .29, -.32 + j * .32, .75, .19, .26, h, f'cov{r.randrange(4) + 1}', faces='T', side=c, skip='B', rz=r.uniform(-.1, .1))
    m.b(0, 0, .75, .02, .02, .55, INK, skip='TB')
    m.cb(0, 0, 1.28, .42, .03, .22, 'head', faces='SN', side=RED)
    return m


def armchair(c='#3f6f74'):
    m = RB('arm')
    m.b(0, 0, .14, .78, .72, .28, c, bevel=.05)
    m.b(0, .30, .30, .78, .18, .62, c, bevel=.05)
    for s in (-1, 1):
        m.b(s * .33, -.02, .30, .14, .66, .30, c, bevel=.04)
        for t in (-1, 1):
            m.b(s * .30, t * .28, 0, .05, .05, .15, INK, skip='BT')
    return m


def build():
    R = Room('room_4F-405_crossword', cells(), 1024, 1.3)
    z = Z + UP
    cols = columns_in('4F', POLY)
    m, used = RB(), [(-59.9, -12.2, -50.5, -9.2), (-62.6, -12.0, -58.4, -9.0)]        # escalator opening and its landing

    def ok(x, y, w, d, rz=0.0, gap=.0, clear=.06):
        if not fits(x, y, w, d, rz, POLY, clear, cols + used, gap):
            return False
        s, c = abs(math.sin(rz)), abs(math.cos(rz))
        W, D = w * c + d * s, w * s + d * c
        used.append((x - W / 2, y - D / 2, x + W / 2, y + D / 2))
        return True

    # reading steps with cushions, two armchairs in front (plan)
    for i in range(3):
        m.cb(-58.35 + i * .0 - (1 - i) * .55 - .28, -17.3, z, .56, 4.8, .30 * (i + 1), 'wood', faces='T', side=OAK, skip='B')
    used.append((-59.8, -19.8, -57.6, -14.8))
    for i, (dx, y, c) in enumerate(((-1.10, -15.8, '#c9622f'), (-.55, -17.9, '#d9a93a'), (0, -16.6, '#3f6f74'), (-1.10, -18.6, '#a8322a'))):
        k = round(dx / .55) + 2
        m.b(-58.63 + dx + .55, y, z + .30 * (k + 1) + .002, .40, .42, .08, c, bevel=.02)
    m.add([(-63.4, -19.4, z + .006), (-60.1, -19.4, z + .006), (-60.1, -15.2, z + .006), (-63.4, -15.2, z + .006)], [(0, 1, 2, 3)], 'A',
          uvs=[RB.atlas.uv('rug', *q) for q in ((0, 0), (1, 0), (1, 1), (0, 1))], raw=True)
    for y in (-15.9, -18.7):
        if ok(-61.7, y, .8, .8, 0):
            m.stamp(piece('arm', armchair), -61.7, y, z, -PI / 2 + PI)
    if ok(-61.7, -17.3, .6, .6):
        m.cyl(-61.7, -17.3, z, .03, .48, 'A', n=6, color=INK, caps='')
        m.cyl(-61.7, -17.3, z + .48, .26, .03, 'A', n=14, color=OAK, caps='TB')
        m.cb(-61.68, -17.3, z + .51, .17, .24, .04, 'cov2', faces='T', side=CREAM, skip='B')
    # new titles near the escalator landing, till beside them
    for i, (x, y) in enumerate(((-62.4, -13.6), (-64.4, -11.2))):
        if ok(x, y, 1.6, 1.1, 0, .1):
            m.stamp(piece(('isl', i), lambda: island(i)), x, y, z)
    if ok(-63.0, -7.55, 3.0, .8, 0, 0, .1):
        m.b(-63.0, -7.6, z, 2.8, .65, 1.0, RED, skip='B')
        m.cb(-63.0, -7.62, z + 1.0, 2.9, .75, .05, 'wood', faces='T', side=OAK)
        for x in (-63.7, -62.4):
            m.b(x, -7.5, z + 1.05, .34, .06, .27, INK, skip='B')
    # shelves round the walls
    n = 0
    P_ = ccw(POLY)
    for i in range(len(P_)):
        a, b = np.array(P_[i]), np.array(P_[(i + 1) % len(P_)])
        l = float(np.linalg.norm(b - a))
        if l < 1.6:
            continue
        d = (b - a) / l
        nr = np.array([-d[1], d[0]])
        q = int((l - .1) / 1.25)
        for j in range(q):
            c = a + d * (l * (j + .5) / q) + nr * .30
            rz = math.atan2(-d[1], -d[0])
            if ok(float(c[0]), float(c[1]), 1.22, .36, rz):
                m.stamp(piece(('tall', n % 3), lambda: tall(n % 3)), float(c[0]), float(c[1]), z, rz)
                n += 1
    # low shelves in rows on the south side, children's shelf with toys at the east end
    k = 0
    for y in (-21.6, -23.6, -25.6):
        for x in (-65.4, -62.6, -58.6, -55.8, -53.0):
            if ok(x, y, 2.45, .82, 0, .35, .5):
                kind = 1 if x > -54 else 2 if (k % 7) == 3 else 0
                m.stamp(piece(('low', kind), lambda: low(kind)), x, y, z)
                k += 1
    # pendant lamps
    for x, y in ((-62.4, -13.6), (-61.7, -17.3), (-64.0, -22.6), (-57.2, -22.6), (-58.6, -17.3), (-53.0, -24.6)):
        if in_poly((x, y), POLY):
            m.b(x, y, z + 2.75, .012, .012, 2.45, INK, skip='TB')
            m.lathe([(.30, 2.55), (.10, 2.78)], 'A', n=14, x=x, y=y, z=z, color=RED)
            m.lathe([(.295, 2.55), (.095, 2.78)], 'A', n=14, x=x, y=y, z=z, color='#f3dcb0', flip=True)
            m.glow(x, y, z + 2.57, .12, .12, .10, 'warm')
    R.node('unit_4F-405_dress', m, dict(unit='4F-405'))
    print('tall shelves', n, 'low', k)
    return R


VIEWS = {
    'hall': dict(eye=(-64.6, -13.2, Z + 1.7), at=(-57.5, -22.0, Z + 1.0), lens=18, size=(960, 600), samples=44, levels=('4F',), lamps=[(-61, -18, Z + 5.1, 10, 16, 900)], exposure=.4),
    'top': dict(eye=(-59, -40, Z + 24), at=(-59, -17.5, Z), lens=34, size=(900, 800), samples=32, levels=('4F',), hide=('ceiling', 'unit_4F-405_shell'), sun=3),
}
