"""Play 'N' Learn, fourth floor. The Feb-24 plan marks the unit 'under fitout' and no photo exists: everything here is a guess,
kept to the usual parts of a soft-play and learning centre."""
from . import paint as P
from .kit import *            # noqa: F401,F403

Z = FLOOR['4F']
U = UNIT['4F-404']
POLY = U['polygon']
RED, YEL, BLU, GRN, WHT, OAK, INK = '#e0483a', '#f2c230', '#3f8fd0', '#4fae5a', '#f4f1ea', '#c9a578', '#2a2c33'
PAL = (RED, YEL, BLU, GRN)


def cells():
    return {'balls': (P.balls, 256, 256), 'wood': (P.wood, 128, 64), 'toys': (P.shelf, 256, 128, 'toys', 3, 12, '#efe3cc', '#c9a578'), 'books': (P.shelf, 192, 96, 'books', 3, 13, '#efe3cc', '#c9a578'),
            'rug': (P.carpet, 128, 128, 9, '#8fc9d9', ('#e0483a', '#f2c230', '#f4f1ea')), 'abc': (P.mosaic, 128, 64, 6, '#3f8fd0'), 'board': (P.board, 96, 64, '#2f5a4a', 4)}


register('net_mask', img='net', t=(1, 1), r=.9, mask=1, ds=1)


def _net():
    """Climbing net: knotted cord on transparent ground."""
    w = h = 128
    x, y = P.grid(w, h)
    u, v = (x + y) * 6 % 1, (x - y) * 6 % 1
    a = (np.minimum(u, 1 - u) < .10) | (np.minimum(v, 1 - v) < .10)
    return np.ones((h, w, 3)) * P.hexc('#f0ede4'), a.astype(float)


P.img_net = _net


def net(m, a, b, z0, z1):
    """Vertical net from a to b; mesh of 0.17 m."""
    l = math.dist(a, b)
    m.add([(*a, z0), (*b, z0), (*b, z1), (*a, z1)], [(0, 1, 2, 3)], 'net_mask', uvs=[(0, 0), (l, 0), (l, z1 - z0), (0, z1 - z0)])


def frame_(m, x0, y0, nx, ny, z, s=1.6, floors=(0, 1.35, 2.70), roof=4.05):
    """Padded play frame: posts, decks, nets on the outside."""
    for i in range(nx + 1):
        for j in range(ny + 1):
            m.cyl(x0 + i * s, y0 + j * s, z, .065, roof, 'A', n=7, color=PAL[(i + j) % 4], caps='T')
    for k, f in enumerate(list(floors) + [roof - .06]):
        for i in range(nx):
            for j in (0, ny):
                m.b(x0 + (i + .5) * s, y0 + j * s, z + f, s - .13, .10, .10, PAL[(k + i) % 4], skip='EW')
        for j in range(ny):
            for i in (0, nx):
                m.b(x0 + i * s, y0 + (j + .5) * s, z + f, .10, s - .13, .10, PAL[(k + j + 1) % 4], skip='NS')
        if 0 < k < len(floors):
            for i in range(nx):
                for j in range(ny):
                    if (i * 2 + j * 3 + k) % 5:
                        m.b(x0 + (i + .5) * s, y0 + (j + .5) * s, z + f, s - .02, s - .02, .08, ('#5a9fd6', '#f0b93a', '#69b56f')[(i + j + k) % 3])
    X1, Y1 = x0 + nx * s, y0 + ny * s
    for a, b in (((x0, y0), (X1, y0)), ((X1, y0), (X1, Y1)), ((X1, Y1), (x0, Y1)), ((x0, Y1), (x0, y0))):
        net(m, a, b, z + 1.45, z + roof - .1)


def tube_slide(m, pts, r, c):
    m.tube(pts, r, 'A', n=10, color=c, caps=False)
    a, b = np.array(pts[-1], float), np.array(pts[-2], float)
    d = (a - b) / np.linalg.norm(a - b)
    m.tube([a - d * .08, a + d * .02], r * 1.12, 'A', n=10, color=WHT, caps=False)
    m.tube([a + d * .021, a + d * .022], r * .96, 'A', n=10, color='#3a3f4a', caps=True)


def kids_table(c):
    m = RB('kt')
    m.cyl(0, 0, .46, .52, .05, 'A', n=16, color=WHT, caps='TB')
    m.cyl(0, 0, 0, .06, .46, 'A', n=6, color=c, caps='')
    m.cyl(0, 0, 0, .28, .03, 'A', n=10, color=c, caps='T')
    for i in range(5):
        a = i * 2 * PI / 5
        m.cyl(.82 * math.cos(a), .82 * math.sin(a), 0, .15, .28, 'A', n=8, r2=.17, color=PAL[i % 4], caps='T')
    for i in range(6):
        a = i * 1.05 + .3
        m.b(.28 * math.cos(a), .28 * math.sin(a), .51, .09, .09, .07, PAL[(i + 1) % 4], rz=a, skip='B')
    return m


def house():
    m = RB('house')
    for y in (-.6, .6):
        m.b(-.62, y, 0, .36, .05, 1.2, '#f4e3c4', skip='B')
        m.b(.62, y, 0, .36, .05, 1.2, '#f4e3c4', skip='B')
        m.b(0, y, .90, .90, .05, .30, '#f4e3c4')
    for x in (-.8, .8):
        m.b(x, 0, 0, .05, 1.25, 1.2, BLU, skip='B')
    for s in (-1, 1):
        q = [(-.95, s * .75, 1.12), (.95, s * .75, 1.12), (.95, 0, 1.72), (-.95, 0, 1.72)]
        q = q if s < 0 else [q[1], q[0], q[3], q[2]]
        m.add(q, [(0, 1, 2, 3)], 'A', color=RED)
        m.add(q[::-1], [(0, 1, 2, 3)], 'A', color='#b8382c')
    for x, s in ((-.8, -1), (.8, 1)):
        t = [(x, -.62, 1.2), (x, .62, 1.2), (x, 0, 1.68)]
        m.add(t if s > 0 else t[::-1], [(0, 1, 2)], 'A', color=BLU)
        m.add(t[::-1] if s > 0 else t, [(0, 1, 2)], 'A', color=BLU)
    return m


def build():
    R = Room('room_4F-404_playnlearn', cells(), 1024, 1.2, .5)
    z = Z + UP
    cols = columns_in('4F', POLY)
    m, used = RB(), []

    def ok(x, y, w, d, rz=0.0, gap=.0, clear=.25):
        if not fits(x, y, w, d, rz, POLY, clear, cols + used, gap):
            return False
        s, c = abs(math.sin(rz)), abs(math.cos(rz))
        W, D = w * c + d * s, w * s + d * c
        used.append((x - W / 2, y - D / 2, x + W / 2, y + D / 2))
        return True

    # reception with cubbies for shoes behind it, just inside the north front (n = -3.71)
    if ok(-17.0, -6.4, 3.6, 1.2):
        m.b(-17.0, -6.3, z, 3.4, .7, 1.05, WHT, skip='B')
        for i in range(8):
            m.cyl(-18.45 + i * .415, -5.955, z + .35 + .22 * (i % 2), .13, .02, 'A', n=12, color=PAL[i % 4], R=rotx(-PI / 2), caps='T')
        m.cb(-17.0, -6.3, z + 1.05, 3.5, .8, .05, 'wood', faces='T', side=OAK)
        m.b(-17.7, -6.4, z + 1.10, .34, .06, .27, INK, skip='B')
    for i in range(3):
        if ok(-24.9, -6.6 - i * 1.65, 1.6, .5, PI / 2, 0, .1):
            m.cb(-25.05, -6.6 - i * 1.65, z, .42, 1.6, 1.3, 'books', faces='E', side=OAK, skip='BW')
    # big play frame along the west side: 8.0 x 9.6 m grid of 1.6 m
    x0, y0, nx, ny = -24.2, -26.6, 4, 7
    frame_(m, x0, y0, nx, ny, z)
    used.append((x0 - .3, y0 - .3, x0 + nx * 1.6 + 2.9, y0 + ny * 1.6 + .3))
    X1 = x0 + nx * 1.6
    t = np.linspace(0, 1, 12)
    tube_slide(m, [(X1 - .3 + 2.35 * math.sin(a * PI * .85), y0 + 1.5 + 2.6 * a, z + 3.3 - 2.75 * a) for a in t], .42, YEL)
    tube_slide(m, [(X1 - .2 + 2.0 * math.sin(a * PI * .8), y0 + 9.6 - 3.0 * a, z + 2.0 - 1.45 * a) for a in t], .42, RED)
    for i in range(10):                                            # wave slide, two lanes
        a, b = i / 10, (i + 1) / 10
        f = lambda q: z + 1.42 - 1.36 * q + .10 * math.sin(q * 3 * PI)
        for k in (0, 1):
            y = y0 + 5.0 + k * .75
            m.add([(X1 + 2.5 * a, y, f(a)), (X1 + 2.5 * b, y, f(b)), (X1 + 2.5 * b, y + .72, f(b)), (X1 + 2.5 * a, y + .72, f(a))], [(0, 1, 2, 3)], 'A', color=(BLU, GRN)[k], smooth=True)
        for y in (y0 + 4.97, y0 + 6.50):
            q = [(X1 + 2.5 * a, y, f(a) - .12), (X1 + 2.5 * b, y, f(b) - .12), (X1 + 2.5 * b, y, f(b) + .22), (X1 + 2.5 * a, y, f(a) + .22)]
            m.add(q + q, [(0, 1, 2, 3), (7, 6, 5, 4)], 'A', color=WHT)
    # ball pit
    if ok(-11.0, -20.6, 4.4, 3.6, 0, .1):
        cx, cy = -11.0, -20.6
        for sx, sy, w, d in ((0, -1.65, 4.2, .28), (0, 1.65, 4.2, .28), (-1.96, 0, .28, 3.02), (1.96, 0, .28, 3.02)):
            m.b(cx + sx, cy + sy, z, w, d, .62, YEL if w > 1 else RED, bevel=.05)
        m.cb(cx, cy, z, 3.66, 3.04, .46, 'balls', faces='T', skip='BNSEW')
        r = rnd('ball')
        for i in range(26):
            m.ellipsoid(cx + r.uniform(-1.7, 1.7), cy + r.uniform(-1.4, 1.4), z + .47, .055, .055, .055, 'A', n=6, m=4, color=PAL[i % 4])
    # trampolines
    for i in range(4):
        x, y = -5.6 + (i % 2) * 2.7, -26.4 - (i // 2) * 2.7
        if ok(x, y, 2.6, 2.6):
            m.b(x, y, z, 2.6, 2.6, .30, BLU, skip='B')
            m.b(x, y, z + .30, 2.1, 2.1, .005, '#23262c', skip='B')
            for s in (-1, 1):
                m.b(x + s * 1.17, y, z + .30, .24, 2.6, .06, YEL, skip='B')
                m.b(x, y + s * 1.17, z + .30, 2.1, .24, .06, YEL, skip='B')
    # learning corner: rug, round tables, low shelves, activity wall
    m.add([(1.6, -34.4, z + .006), (7.4, -34.4, z + .006), (7.4, -26.0, z + .006), (1.6, -26.0, z + .006)], [(0, 1, 2, 3)], 'A',
          uvs=[RB.atlas.uv('rug', *q) for q in ((0, 0), (1, 0), (1, 1), (0, 1))], raw=True)
    for i, (x, y) in enumerate(((3.0, -27.8), (5.9, -29.0), (3.1, -30.9), (6.0, -32.4))):
        if ok(x, y, 2.0, 2.0):
            m.stamp(piece(('kt', i % 4), lambda: kids_table(PAL[i % 4])), x, y, z)
    for i in range(4):
        x = -1.0 + i * 2.5
        if ok(x, -23.62, 2.4, .42, 0, 0, .12):
            m.cb(x, -23.62, z, 2.4, .40, .95, 'toys', faces='S', side=OAK, skip='BN')
            m.cq((x - 1.1, -23.50, z + 1.15), (x + 1.1, -23.50, z + 1.15), (x + 1.1, -23.50, z + 2.25), (x - 1.1, -23.50, z + 2.25), 'abc' if i % 2 else 'board')
    # foam blocks and a play house towards the south-east point, sparse
    if ok(-9.0, -31.6, 2.0, 1.6, 0, .3):
        m.stamp(house(), -9.0, -31.6, z)
    if ok(11.0, -39.2, 2.0, 1.6, 0, .3):
        m.stamp(house(), 11.0, -39.2, z, .0)
    r = rnd('blocks')
    for i in range(16):
        x, y = r.uniform(-14, 14), r.uniform(-41, -33)
        s = r.choice((.4, .5, .6))
        if ok(x, y, s * 1.4, s * 1.4, 0, .4):
            if i % 3:
                m.b(x, y, z, s, s, s, PAL[i % 4], rz=r.uniform(0, 1), bevel=.03)
            else:
                m.cyl(x, y, z, s * .5, s, 'A', n=14, color=PAL[i % 4], caps='T')
    # benches for parents by the entrance
    for x in (-11.6, -9.6):
        if ok(x, -7.6, 1.7, .5, 0, .1):
            m.cb(x, -7.6, z + .38, 1.6, .45, .07, 'wood', faces='T', side=OAK)
            for s in (-1, 1):
                m.b(x + s * .65, -7.6, z, .07, .40, .38, INK, skip='BT')
    # round cloud lamps
    c = RB()
    for x, y, r_ in ((-14.0, -9.5, .7), (-10.8, -13.5, .5), (-13.2, -16.6, .6), (-4.2, -27.8, .8), (4.4, -30.0, .8), (-8.6, -34.6, .6), (2.0, -37.0, .6)):
        if in_poly((x, y), POLY):
            c.cyl(x, y, Z + 3.7, r_, .14, 'A', n=20, color=WHT, caps='T')
            c.poly([(x + r_ * .96 * math.cos(a), y + r_ * .96 * math.sin(a), Z + 3.698) for a in np.linspace(0, -2 * PI, 21)[:-1]], 'A', uvs=[RB.atlas.uv('shop', .5, .5)] * 20, raw=True)
            c.b(x, y, Z + 3.84, .015, .015, 1.4, INK, skip='TB')
    R.node('unit_4F-404_dress', m, dict(unit='4F-404'))
    R.node('room_4F-404_ceiling', c, dict(role='ceiling'))
    return R


VIEWS = {
    'hall': dict(eye=(-9.4, -8.6, Z + 1.8), at=(-18.0, -21.0, Z + 1.7), lens=18, size=(960, 600), samples=44, levels=('4F',), lamps=[(-16, -15, Z + 5.1, 14, 18, 1100), (0, -31, Z + 5.1, 20, 12, 900)], exposure=.4),
    'top': dict(eye=(-6, -64, Z + 40), at=(-6, -22, Z), lens=36, size=(1000, 850), samples=32, levels=('4F',), hide=('ceiling', 'unit_4F-404_shell'), sun=3),
}
