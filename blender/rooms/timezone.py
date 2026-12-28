"""Timezone, fourth floor. No interior photo exists: a restrained family arcade with the usual machine types.
Claw machines face the passage, game islands behind them, racers on the west side, hoops on the east wall, prize counter at the back."""
from . import paint as P
from .kit import *            # noqa: F401,F403

Z = FLOOR['4F']
U = UNIT['4F-401']
POLY = U['polygon']
INK, RED, STEEL = '#16161b', '#c8351f', '#9aa0a6'


def cells():
    A = P.arcade
    return {**{f's{i}': (A, 128, 96, i) for i in range(6)}, 'plush': (P.plush, 192, 128, 5, ('#ff6fa8', '#ffd23f', '#5ac8fa', '#8ae05a', '#ff8a3d', '#c08aff', '#fff3e0'), .55),
            'prize': (P.shelf, 256, 160, 'toys', 5, 33, '#2a1748', '#5a3f8f', .30), 'carpet': (P.carpet, 256, 256, 6),
            'm_red': (P.fascia, 128, 48, '#ff4a2a', '#d81f3a', 'sun', 1), 'm_blue': (P.fascia, 128, 48, '#2a7cff', '#5a2ae0', 'sun', 1), 'm_yel': (P.fascia, 128, 48, '#ffb21f', '#ff6a1f', 'sun', 1),
            'm_grn': (P.fascia, 128, 48, '#2ad07a', '#1f9ad0', 'sun', 1), 'pink': (P.flat, 16, 16, '#ff3f9e', 1), 'blue': (P.flat, 16, 16, '#3f7bff', 1), 'cyan': (P.flat, 16, 16, '#2fd6ff', 1), 'amber': (P.flat, 16, 16, '#ffab2a', 1),
            'hockey': (P.tiles, 128, 64, '#e9f1f6', '#4a7fd0', 2, 4, 2, False)}


def upright(k):
    """Cabinet with side panels, lit marquee, angled screen and joystick shelf."""
    m = RB('upright')
    c = ('#c22f2a', '#2558c0', '#e0a01c', '#6a35b8')[k % 4]
    side = [(-.42, 0), (.36, 0), (.36, 1.86), (-.20, 1.98), (-.34, 1.78), (-.12, 1.50), (-.20, 1.08), (-.46, .94), (-.46, .80), (-.36, .74)]
    for s in (-1, 1):
        pts = [(s * .37, y, z) for y, z in side]
        for off, f in ((0, s), (-.03 * s, -s)):
            q = [(x + off, y, z) for x, y, z in pts]
            t, tri = tess([ccw([(y, z) for _, y, z in q])])
            m.add([(q[0][0], a, b) for a, b in t], tri if f > 0 else [r[::-1] for r in tri], 'A', color=c)
        for (y0, z0), (y1, z1) in zip(side[2:9], side[3:10]):
            m.add([(s * .37, y0, z0), (s * .34, y0, z0), (s * .34, y1, z1), (s * .37, y1, z1)][::s], [(0, 1, 2, 3)], 'A', color='#f2f0ea')
    x = .34
    m.cq((-x, -.34, 1.78), (x, -.34, 1.78), (x, -.21, 1.97), (-x, -.21, 1.97), ('m_red', 'm_blue', 'm_yel', 'm_grn')[k % 4])
    m.add([(-x, -.12, 1.50), (x, -.12, 1.50), (x, -.33, 1.78), (-x, -.33, 1.78)], [(0, 1, 2, 3)], 'A', color=INK)
    m.cq((-x, -.19, 1.08), (x, -.19, 1.08), (x, -.11, 1.50), (-x, -.11, 1.50), f's{k}')
    m.add([(-x, -.45, .94), (x, -.45, .94), (x, -.19, 1.08), (-x, -.19, 1.08)], [(0, 1, 2, 3)], 'A', color='#26262e')
    m.add([(-x, -.35, .06), (x, -.35, .06), (x, -.45, .80), (-x, -.45, .80)], [(0, 1, 2, 3)], 'A', color=INK)
    m.add([(-x, -.45, .80), (x, -.45, .80), (x, -.45, .94), (-x, -.45, .94)], [(0, 1, 2, 3)], 'A', color='#33333c')
    m.b(0, .35, 0, .74, .02, 1.86, INK, skip='SB')
    m.add([(-x, -.20, 1.98), (x, -.20, 1.98), (x, .36, 1.86), (-x, .36, 1.86)], [(0, 1, 2, 3)], 'A', color=INK)
    for i, sx in enumerate((-.18, .16)):
        m.b(sx, -.33, .99, .02, .02, .10, '#c9ccd0', skip='B')
        m.ellipsoid(sx, -.33, 1.11, .032, .032, .032, 'A', n=5, m=3, color=('#ff3a2a', '#ffd21f')[i])
        for j in range(3):
            m.b(sx + .07 + j * .045, -.31 - .02 * (j % 2), 1.0, .03, .03, .02, ('#ffd21f', '#2fd6ff', '#ff3f9e')[j], skip='B')
    m.glow(0, -.462, .84, .30, .01, .05, 'amber', skip='N')
    return m


def claw():
    """Claw machine: lit box of soft toys behind frame posts, prize chute, gantry with claw."""
    m = RB('claw')
    m.b(0, 0, 0, 1.0, .95, .78, RED, skip='B')
    m.cb(0, -.485, .14, .92, .02, .50, 'm_yel', faces='S', side=RED, skip='N')
    m.b(-.26, -.50, .20, .34, .03, .34, INK, skip='N')
    m.b(.18, -.60, .78, .44, .22, .07, '#33333c')
    m.b(.10, -.62, .85, .025, .025, .10, '#c9ccd0', skip='B')
    m.ellipsoid(.10, -.62, .97, .035, .035, .035, 'A', n=5, m=3, color='#ff3a2a')
    m.glow(.28, -.62, .85, .07, .07, .02, 'cyan', skip='B')
    # toys: textured mound plus a few real bodies
    m.cb(0, .0, .78, .90, .84, .26, 'plush', faces='SNEWT', skip='B')
    for x, y, r, c in ((-.25, -.18, .13, '#ff6fa8'), (.12, .10, .15, '#5ac8fa'), (.28, -.20, .11, '#ffd23f'), (-.10, .22, .12, '#8ae05a')):
        m.ellipsoid(x, y, 1.10, r, r, r * .95, 'A', n=7, m=5, color=c)
        for s in (-1, 1):
            m.ellipsoid(x + s * r * .6, y, 1.10 + r * .8, r * .35, r * .25, r * .35, 'A', n=5, m=3, color=c)
    m.cq((.44, .44, .80), (-.44, .44, .80), (-.44, .44, 1.84), (.44, .44, 1.84), 'pink', u=(.5, .5), v=(.5, .5))
    m.cq((-.44, .43, .80), (.44, .43, .80), (.44, .43, 1.84), (-.44, .43, 1.84), 'm_blue')
    for sx in (-1, 1):
        for sy in (-1, 1):
            m.b(sx * .475, sy * .45, .78, .05, .05, 1.08, '#e9e9ee', skip='TB')
    m.b(0, 0, 1.86, 1.0, .95, .10, INK)
    m.glow(0, 0, 1.85, .80, .75, .01, 'shop', skip='T')
    m.cb(0, 0, 1.96, 1.02, .97, .28, 'm_red', faces='SNEW', side=RED, skip='B')
    m.b(0, -.02, 1.76, .84, .03, .03, STEEL)
    m.b(.08, -.02, 1.52, .015, .015, .24, STEEL, skip='TB')
    m.cyl(.08, -.02, 1.46, .05, .07, 'A', n=6, color=STEEL, caps='TB')
    for i in range(3):
        a = i * 2 * PI / 3
        m.rod((.08 + .03 * math.cos(a), -.02 + .03 * math.sin(a), 1.47), (.08 + .10 * math.cos(a), -.02 + .10 * math.sin(a), 1.32), .018, STEEL)
    return m


def racer(k):
    """Sit-down racer: screen housing, wheel, bucket seat. Player looks towards +y."""
    m = RB('racer')
    c = ('#c22f2a', '#2558c0')[k]
    m.b(0, .95, 0, .95, .55, 1.05, c, skip='B')
    m.b(0, .95, 1.05, 1.05, .40, .95, INK, skip='B')
    m.cq((-.46, .745, 1.12), (.46, .745, 1.12), (.46, .745, 1.80), (-.46, .745, 1.80), f's{k * 2 + 1}')
    m.cb(0, .90, 2.0, 1.05, .30, .26, ('m_yel', 'm_blue')[k], faces='SEW', side=INK, skip='B')
    m.add([(-.40, .67, .72), (.40, .67, .72), (.40, .73, 1.06), (-.40, .73, 1.06)], [(0, 1, 2, 3)], 'A', color='#26262e')
    R = rotx(PI / 2 - .5)
    m.lathe([(.13, .0), (.17, .02), (.13, .04)], 'A', n=10, x=0, y=.54, z=.92, color='#141418', R=R)
    m.rod((0, .54, .92), (0, .70, .84), .05, STEEL)
    m.b(0, .15, 0, .80, 1.3, .10, INK, skip='B')
    m.b(0, -.18, .10, .50, .55, .28, c, bevel=.05)
    m.b(0, -.46, .30, .50, .14, .72, c, bevel=.05)
    m.b(0, -.386, .42, .24, .01, .50, '#f2f0ea', skip='N')
    for s in (-1, 1):
        m.glow(s * .475, .95, .10, .015, .50, .03, 'cyan', skip='')
        m.b(s * .24, -.20, .30, .06, .46, .16, c, skip='B')
    return m


def hoop():
    """Basketball lane 0.95 m wide, player at -y."""
    m = RB('hoop')
    c = '#e06a1c'
    for s in (-1, 1):
        m.b(s * .46, 0, 0, .05, 2.4, .90, INK, skip='B')
        for y in (-1.15, .2, 1.15):
            m.b(s * .46, y, .90, .04, .04, 1.65, STEEL, skip='TB')
        m.b(s * .46, 0, 2.53, .05, 2.4, .05, c)
        for z in (1.25, 1.6, 1.95, 2.3):
            m.rod((s * .46, -1.15, z), (s * .46, 1.15, z), .012, '#e9e9ee')
    m.add([(-.44, -1.18, .72), (.44, -1.18, .72), (.44, 1.0, 1.05), (-.44, 1.0, 1.05)], [(0, 1, 2, 3)], 'A', color=c)
    m.b(0, -1.18, 0, .92, .05, .74, INK, skip='B')
    m.b(0, 1.15, 1.6, .90, .04, .72, '#f2f0ea')
    m.b(0, 1.12, 1.72, .36, .02, .28, c)
    m.lathe([(.20, 0), (.225, .012), (.20, .024)], 'A', n=12, x=0, y=.86, z=1.72, color='#ff4a1f')
    m.lathe([(.12, -.30), (.20, 0)], 'A', n=10, x=0, y=.86, z=1.72, color='#f2f0ea')
    m.cb(0, .95, 2.58, .95, .12, .32, 'm_red', faces='SN', side=INK)
    for x, y, z in ((-.2, -.9, .88), (.15, -.95, .87), (.0, -.6, .92)):
        m.ellipsoid(x, y, z, .11, .11, .11, 'A', n=8, m=5, color='#d2691e')
    return m


def hockey():
    m = RB('hockey')
    m.b(0, 0, .10, 1.25, 2.4, .62, '#1f2a6a', skip='BT')
    m.b(0, 0, 0, 1.0, 2.1, .10, INK, skip='BT')
    m.cb(0, 0, .72, 1.15, 2.3, .06, 'hockey', faces='T', side='#1f2a6a', skip='B')
    for s in (-1, 1):
        m.b(s * .62, 0, .72, .09, 2.45, .13, '#f2f0ea', skip='B')
        m.b(0, s * 1.19, .72, 1.25, .09, .13, '#f2f0ea', skip='B')
        m.glow(s * .67, 0, .60, .012, 2.2, .03, 'cyan')
        m.b(s * .62, 0, .85, .05, .05, 1.15, STEEL, skip='TB')
        m.cyl(.15 * s, s * .75, .785, .07, .05, 'A', n=10, color='#ff3a2a', caps='T')
    m.cb(0, 0, 1.95, 1.4, .30, .26, 'm_blue', faces='SNEW', side=INK)
    m.glow(0, 0, 1.94, 1.1, .12, .01, 'shop', skip='T')
    return m


def pusher():
    """Round token game for six players."""
    m = RB('pusher')
    n = 8
    m.lathe([(.80, 0), (.95, .10), (.95, .86), (1.05, .92), (1.05, .98), (.86, 1.02)], 'A', n=n, color='#6a35b8', smooth=False)
    A = np.linspace(0, 2 * PI, n + 1)
    for i in range(n):
        a, b = A[i], A[i + 1]
        p = lambda t, r, z: (r * math.cos(t), r * math.sin(t), z)
        m.cq(p(a, .80, 1.02), p(b, .80, 1.02), p(b, .80, 1.62), p(a, .80, 1.62), 'plush' if i % 2 else 's5', u=(.1, .6), v=(.1, .8))
        m.cq(p(a, 1.02, 1.66), p(b, 1.02, 1.66), p(b, 1.02, 2.0), p(a, 1.02, 2.0), 'm_yel' if i % 2 else 'm_red')
        m.glow(*p((a + b) / 2, .965, .82), .02, .5, .03, 'pink', rz=(a + b) / 2)
    m.poly([(1.02 * math.cos(a), 1.02 * math.sin(a), 2.0) for a in A[:-1]], 'A', color=INK)
    m.poly([(1.02 * math.cos(a), 1.02 * math.sin(a), 1.66) for a in A[:-1]][::-1], 'A', color=INK)
    return m


def neon(m, path, z, cell, w=.07, h=.05, closed=True):
    """Light line along a plan path."""
    n = len(path)
    for i in range(n if closed else n - 1):
        a, b = path[i], path[(i + 1) % n]
        l = math.dist(a, b)
        m.glow((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z, l + w * .5, w, h, cell, rz=math.atan2(b[1] - a[1], b[0] - a[0]))


def build():
    R = Room('room_4F-401_timezone', cells(), 1024, 1.8, .4)
    z = Z + UP
    cols = columns_in('4F', POLY)
    used = []

    def ok(x, y, w, d, rz=0.0, gap=.05, clear=.15):
        if not fits(x, y, w, d, rz, POLY, clear, cols + used, gap):
            return False
        s, c = abs(math.sin(rz)), abs(math.cos(rz))
        W, D = w * c + d * s, w * s + d * c
        used.append((x - W / 2, y - D / 2, x + W / 2, y + D / 2))
        return True

    up, rc = [[], [], [], []], [[], []]
    cl, hp, hk, pu = [], [], [], []
    r = rnd('tz')
    # row of claw machines facing the passage, open entrance in the middle
    for i in range(20):
        x = -37.6 + i * 1.32
        if not (-26.4 < x < -20.6) and ok(x, 7.0, 1.02, 1.25):
            cl.append((x, 7.0, z, 0))
    # prize counter on the west side, behind the toilets block
    m = RB()
    m.b(-40.2, 24.4, z, 1.0, 8.4, 1.0, '#2a1748', skip='B')
    m.cb(-39.68, 24.4, z + .12, .03, 8.2, .70, 'prize', faces='E', side=INK, v=(.4, 1))
    m.b(-40.2, 24.4, z + 1.0, 1.1, 8.5, .06, '#f2f0ea')
    m.glow(-39.66, 24.4, z + .06, .02, 8.2, .03, 'pink')
    for i in range(4):
        y = 21.3 + i * 2.1
        m.cq((-41.55, y - 1.02, z + .2), (-41.55, y + 1.02, z + .2), (-41.55, y + 1.02, z + 2.6), (-41.55, y - 1.02, z + 2.6), 'prize')
        m.b(-41.62, y + 1.05, z, .30, .05, 2.75, '#5a3f8f', skip='B')
    m.b(-41.60, 24.4, z + 2.65, .35, 8.6, .30, '#2a1748')
    m.glow(-41.38, 24.4, z + 2.68, .03, 8.4, .05, 'amber')
    used.append((-42.5, 19.6, -38.9, 29.2))
    # bear prizes on the counter
    for i, c in enumerate(('#ff6fa8', '#5ac8fa', '#ffd23f')):
        y = 22.0 + i * 2.2
        m.ellipsoid(-40.2, y, z + 1.26, .20, .20, .22, 'A', n=8, m=5, color=c)
        m.ellipsoid(-40.2, y, z + 1.58, .15, .15, .15, 'A', n=8, m=5, color=c)
    # racers along the north-west, facing the wall side
    for i in range(6):
        x = -36.2 + i * 1.22
        if ok(x, 34.4, 1.1, 2.0):
            rc[i % 2].append((x, 34.2, z, 0))
    for i in range(6):
        x = -36.2 + i * 1.22
        if ok(x, 39.4, 1.1, 2.0):
            rc[(i + 1) % 2].append((x, 39.2, z, 0))
    # basketball lanes, backs to the east wall
    for i in range(7):
        y = 11.2 + i * 1.06
        if ok(-9.9, y, 2.5, 1.0, 0, 0, .1):
            hp.append((-9.9, y, z, -PI / 2))
    # air hockey and token games
    for x, y in ((-14.4, 22.6), (-14.4, 26.4), (-18.4, 24.5)):
        if ok(x, y, 1.45, 2.6, 0, .5):
            hk.append((x, y, z, 0))
    for x, y in ((-23.4, 13.6), (-23.4, 27.0), (-31.6, 20.2)):
        if ok(x, y, 2.2, 2.2, 0, .6):
            pu.append((x, y, z, 0))
    # islands of uprights, back to back
    k = 0
    for y in (12.0, 16.4, 20.8, 25.2, 29.6, 34.0, 38.4):
        for x0 in (-36.4, -30.6, -20.4, -14.6):
            for i in range(4):
                x = x0 + i * .86
                for s in (0, 1):
                    yy = y + (.42 if s else -.42)
                    if ok(x, yy, .78, .82, 0, .0, .4):
                        up[(k + i) % 4].append((x, yy, z, PI if s else 0))
            k += 1
    # card kiosks and a low barrier rail at the entrance
    for x in (-27.4, -19.6):
        if ok(x, 5.6, .6, .5, 0, .1):
            m.b(x, 5.6, z, .52, .42, 1.55, RED, skip='B')
            m.cb(x, 5.385, z + .95, .40, .02, .42, 's0', faces='S', side=INK, skip='N')
    # party corner: long table and benches
    if ok(-26.0, 40.6, 5.0, 2.2, 0, .3):
        m.b(-26.0, 40.6, z + .70, 4.4, .80, .05, '#f2f0ea')
        for s in (-1, 1):
            m.b(-26.0 + s * 1.7, 40.6, z, .08, .6, .70, INK, skip='BT')
            m.b(-26.0, 40.6 + s * .80, z + .40, 4.4, .34, .06, ('#ff3f9e', '#2f9fd0')[s > 0])
            for t in (-1, 1):
                m.b(-26.0 + t * 1.7, 40.6 + s * .80, z, .06, .30, .40, INK, skip='BT')
        for i in range(8):
            m.cyl(-27.9 + i * .55, 40.6 + (.22 if i % 2 else -.22), z + .75, .09, .008, 'A', n=8, color=('#ffd21f', '#ff6fa8', '#5ac8fa')[i % 3], caps='T')
    R.node('unit_4F-401_dress', m, dict(unit='4F-401'))
    R.inst('inst_claw', claw(), cl)
    for i in range(4):
        R.inst(f'inst_upright_{"abcd"[i]}', upright(i), up[i])
    for i in range(2):
        R.inst(f'inst_racer_{"ab"[i]}', racer(i), rc[i])
    R.inst('inst_hoop', hoop(), hp)
    R.inst('inst_hockey', hockey(), hk)
    R.inst('inst_pusher', pusher(), pu)
    # coloured light lines and dark rafts under the ceiling (5.3 m)
    c = RB()
    h = Z + 4.55
    for x, y, r0, cell in ((-31.6, 20.2, 3.2, 'pink'), (-23.4, 13.6, 2.6, 'cyan'), (-23.4, 27.0, 2.6, 'amber'), (-16.2, 24.5, 3.4, 'blue')):
        for q, zz in ((r0, h), (r0 * .62, h - .28)):
            neon(c, [(x + q * math.cos(a), y + q * math.sin(a)) for a in np.linspace(0, 2 * PI, 25)[:-1]], zz, cell)
        for a in (0, 2.1, 4.2):
            c.b(x + r0 * math.cos(a), y + r0 * math.sin(a), h + .05, .015, .015, .70, INK, skip='TB')
    for i, cell in enumerate(('pink', 'blue', 'amber', 'cyan', 'pink')):
        x = -36.6 + i * 6.6
        neon(c, [(x, 9.4), (x + 2.2, 13.4), (x, 17.4), (x + 2.2, 21.4), (x, 25.4), (x + 2.2, 29.4), (x, 33.4)], h + .32, cell, closed=False)
    neon(c, [(-38.2, 5.0), (-9.2, 5.0)], Z + 3.2, 'amber', closed=False)
    R.node('room_4F-401_ceiling', c, dict(role='ceiling'))
    print('claw', len(cl), 'uprights', [len(q) for q in up], 'racers', [len(q) for q in rc], 'hoops', len(hp))
    return R


FILL = [(-24, 12, Z + 5.0, 26, 14, 700), (-25, 30, Z + 5.0, 26, 20, 900)]
VIEWS = {
    'entry': dict(eye=(-23.4, 4.4, Z + 1.7), at=(-25.5, 20, Z + 1.7), lens=17, size=(1000, 620), samples=44, levels=('4F',), lamps=FILL, exposure=.2),
    'hall': dict(eye=(-19.6, 18.2, Z + 1.7), at=(-36, 27, Z + 1.5), lens=18, size=(1000, 620), samples=44, levels=('4F',), lamps=FILL, exposure=.2),
    'top': dict(eye=(-25, -20, Z + 44), at=(-25, 23, Z), lens=36, size=(1000, 900), samples=32, levels=('4F',), hide=('ceiling', 'unit_4F-401_shell'), sun=3),
}
