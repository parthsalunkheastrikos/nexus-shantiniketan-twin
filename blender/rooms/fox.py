"""Fox in the Field, microbrewery over three floors (SF-013, TF-009, 4F-002).

Known from photos: only the outside (int05): charcoal wall, six arched windows on TF, one wide half-round window on 4F, an open dark
dining front on SF. The interior is therefore a plausible brewpub: brick, dark timber, copper tanks, lit bottle wall."""
from . import paint as P
from .kit import *            # noqa: F401,F403

INK, OAK, WALNUT, COPPER_, LEATHER = '#1a1817', '#a9794c', '#5f3f28', '#b9733f', '#6b2f24'


def arch_cell(w, h):
    """Arched window with small panes and daylight behind, as seen from inside."""
    x, y = P.grid(w, h)
    im = P.hexc('#dfe9ee') * (1.04 - .14 * y)[..., None]
    k = w / h
    d = np.hypot((x - .5) * k, np.minimum(y - .5 * k, 0))
    out = d > .5 * k - .035
    bar = (np.minimum((x * 4) % 1, 1 - (x * 4) % 1) < .035) | (np.minimum((y * 6) % 1, 1 - (y * 6) % 1) < .035)
    im = np.where((bar | out | (y > .985))[..., None], P.hexc('#17181a'), im)
    return im, np.where(bar | out | (y > .985), 0, .75)


def cells():
    return {'arch': (arch_cell, 128, 216), 'brick': (P.brick, 192, 192, '#7f4a36', '#4a3d36', 12, 6), 'bottles': (P.shelf, 256, 160, 'bottles', 4, 41, '#e6b56a', '#6a4630', .55),
            'wood': (P.wood, 128, 64, '#a9794c', 2, 4), 'board': (P.board, 96, 144, '#1f2422', 6, .15), 'day': (P.flat, 16, 16, '#dfe9ee', .75), 'glass': (P.tiles, 64, 64, '#c9d9d4', '#8aa39c', 2, 2, 3, False)}


def chair(c=WALNUT, seat=LEATHER):
    m = RB('chair')
    m.b(0, 0, .43, .42, .42, .05, seat, skip='B')
    m.b(0, -.20, .55, .42, .03, .32, c)
    for x in (-.18, .18):
        m.rod((x, -.19, 0), (x, -.21, .86), .035, c)
        m.rod((x, .18, 0), (x, .18, .43), .035, c)
    return m


def table(w=.8, d=.8, c=OAK, ends=False):
    m = RB('table')
    m.cb(0, 0, .72, w, d, .045, 'wood', faces='T', side=c)
    if ends:
        for s in (-1, 1):
            m.b(s * (w / 2 - .25), 0, 0, .08, d * .7, .72, INK, skip='BT')
        m.b(0, 0, .22, w - .5, .05, .06, INK)
    else:
        m.cyl(0, 0, .02, .035, .70, 'A', n=6, color=INK, caps='')
        m.cyl(0, 0, 0, .25, .02, 'A', n=10, color=INK, caps='T')
    return m


def set4(w=.8, seats=4):
    """Table with chairs, optionally a long one."""
    m = RB('set')
    k = piece('ch', chair)
    if seats == 4:
        m.stamp(table(), 0, 0)
        for a in range(4):
            m.stamp(k, .66 * math.sin(a * PI / 2), -.66 * math.cos(a * PI / 2), 0, a * PI / 2)
    else:
        n = seats // 2
        m.stamp(table(w, .95, ends=True), 0, 0)
        for i in range(n):
            x = -w / 2 + (i + .5) * w / n
            m.stamp(k, x, -.74, 0, 0)
            m.stamp(k, x, .74, 0, PI)
    for i in range(1 if seats == 4 else 3):
        x = 0 if seats == 4 else -w / 3 + i * w / 3
        m.cyl(x + .12, .1, .765, .035, .12, 'A', n=6, color='#d9a23f', caps='T')
        m.cyl(x - .10, -.08, .765, .04, .06, 'A', n=6, color='#8a3a24', caps='T')
    return m


def booth():
    """Leather booth for four: two benches with a table between them; 1.9 m wide, 1.3 m deep."""
    m = RB('booth')
    for s in (-1, 1):
        m.b(s * .78, 0, 0, .40, 1.3, .44, LEATHER, bevel=.03)
        m.b(s * .96, 0, 0, .12, 1.3, 1.12, LEATHER, bevel=.03)
        m.b(s * 1.03, 0, 0, .03, 1.34, 1.16, WALNUT, skip='B')
    m.cb(0, 0, .72, .85, 1.2, .045, 'wood', faces='T', side=OAK)
    m.cyl(0, 0, 0, .04, .72, 'A', n=6, color=INK, caps='')
    return m


def pendant(m, x, y, z, drop, c=COPPER_, r=.20):
    m.b(x, y, z - drop, .012, .012, drop, INK, skip='TB')
    m.lathe([(r, -.22), (r * .8, -.08), (.04, .0)], 'A', n=12, x=x, y=y, z=z - drop, color=c)
    m.lathe([(r * .98, -.22), (r * .78, -.08), (.04, -.005)], 'A', n=12, x=x, y=y, z=z - drop, color='#f0c890', flip=True)
    m.glow(x, y, z - drop - .20, .09, .09, .09, 'warm')


def bar(m, x0, x1, y, z, h, back=1.55, taps=8, side=1):
    """Straight bar along x, customers at -y (side = 1) or +y: brick back wall with a lit bottle wall, counter, taps, stools."""
    t = RB()
    L = x1 - x0
    t.b(0, 0, 0, L, .55, 1.06, WALNUT, skip='B')
    for i in range(max(2, int(L / .9))):
        a = -L / 2 + (i + .5) * L / max(2, int(L / .9))
        t.b(a, -.285, .12, L / max(2, int(L / .9)) - .10, .02, .80, '#4c3120', skip='N')
    t.cb(0, -.06, 1.06, L + .1, .78, .06, 'wood', faces='T', side=OAK, color='#e8d6c0')
    t.glow(0, -.42, 1.03, L - .1, .02, .02, 'warm', skip='B')
    t.tube([(-L / 2, -.42, .22), (L / 2, -.42, .22)], .025, 'A', n=6, color=COPPER_)
    n = max(1, round(L / 1.9))
    for i in range(n):
        a, b = -L / 2 + i * L / n, -L / 2 + (i + 1) * L / n
        t.cq((a, back, 0), (b, back, 0), (b, back, h), (a, back, h), 'brick', v=(0, min(1, h / 2.6)))
        t.cq((a + .06, back - .26, 1.12), (b - .06, back - .26, 1.12), (b - .06, back - .26, 2.42), (a + .06, back - .26, 2.42), 'bottles')
        t.b((a + b) / 2, back - .13, 1.06, b - a - .04, .26, .05, OAK, skip='N')
        t.b((a + b) / 2, back - .13, 2.42, b - a - .04, .30, .07, INK, skip='N')
        t.b(a + .03, back - .14, 1.1, .05, .28, 1.36, INK, skip='BTN')
    t.b(L / 2 - .03, back - .14, 1.1, .05, .28, 1.36, INK, skip='BTN')
    t.b(0, back - .32, 0, L, .62, .92, '#3a2a20', skip='BN')
    t.b(0, back - .32, .92, L, .64, .05, '#c9c3b8', skip='N')
    # beer tower: copper pipe with taps
    k = min(taps, int(L / .3))
    t.tube([(-k * .08 - .1, .05, 1.12), (-k * .08 - .1, .05, 1.52), (k * .08 + .1, .05, 1.52), (k * .08 + .1, .05, 1.12)], .045, 'copper', n=8)
    for i in range(k):
        a = -k * .08 + (i + .5) * .16
        t.b(a, -.03, 1.49, .03, .10, .03, '#c9ccd0')
        t.b(a, -.06, 1.52, .025, .03, .16, ('#e8dcc0', '#1a1817')[i % 2], skip='B')
    s = piece('st', lambda: stool(LEATHER, .76, 'A', INK))
    for i in range(int(L / .72)):
        t.stamp(s, -L / 2 + .4 + i * .72, -.78, 0)
    m.stamp(t, (x0 + x1) / 2, y, z, 0 if side > 0 else PI)


def tank(steel=False):
    """Brewing vessel: dished top, jacket bands, cone, legs, manway, gauge. 1.5 m wide, 2.55 m high."""
    m = RB('tank')
    c = 'copper'
    m.lathe([(.12, .32), (.70, .72), (.75, .80), (.75, 1.85), (.70, 1.98), (.45, 2.12), (.16, 2.20), (.12, 2.24), (.12, 2.42), (.0, 2.44)], c, n=22)
    for z in (.80, 1.32, 1.84):
        m.lathe([(.755, z - .03), (.775, z - .02), (.775, z + .02), (.755, z + .03)], 'A', n=22, color='#d9b08a')
    for i in range(4):
        a = PI / 4 + i * PI / 2
        m.b(.56 * math.cos(a), .56 * math.sin(a), 0, .07, .07, .80, '#8d9196', rz=a, skip='T')
    R = rotx(PI / 2)
    m.cyl(0, -.66, 1.42, .22, .14, 'A', n=14, color='#c9ccd0', R=R, caps='T')
    m.cyl(0, -.80, 1.42, .05, .05, 'A', n=8, color='#5a5f64', R=R, caps='T')
    m.cyl(.36, -.62, 1.72, .07, .10, 'A', n=10, color='#f2f0ea', R=R, caps='T')
    m.tube([(0, 0, .34), (0, 0, .16), (0, -.60, .16)], .04, 'A', n=6, color='#c9ccd0')
    m.box(-.25, -.62, .13, .05, .05, .9, 'A', color='#c9ccd0', skip='B')
    return m


def big_window(m, z):
    """Half-round gridded window of the 4F storey from inside: chord 13.4 m, rise 4.1 m, sill at 0.30 m (same numbers as the shell)."""
    c, h, z0, y = 13.4, 4.1, .30, 25.40 + .22
    R_ = (c * c / 4 + h * h) / (2 * h)
    zc = z0 + h - R_
    a = math.asin(c / 2 / R_)
    arc = [(R_ * math.sin(t), zc + R_ * math.cos(t)) for t in np.linspace(-a, a, 25)]
    uv = RB.atlas.uv('day', .5, .5)
    # seen from the north: x runs from right to left
    m.add([(x, y, z + q) for x, q in arc], [tuple(range(len(arc)))[::1]], 'A', uvs=[uv] * len(arc), raw=True)
    for (x0, q0), (x1, q1) in zip(arc[:-1], arc[1:]):
        m.beam((x0, y + .04, z + q0), (x1, y + .04, z + q1), .10, .14, 'A', color=INK, skip_ends=True)
    m.b(0, y + .04, z + z0 - .07, c + .2, .10, .14, INK)
    for i in range(1, 19):
        x = -c / 2 + c * i / 19
        t = zc + math.sqrt(R_ * R_ - x * x)
        m.b(x, y + .02, z + z0, .035, .04, t - z0, INK, skip='TBS')
    for q in np.arange(z0 + .82, z0 + h - .2, .82):
        hw = math.sqrt(max(0, R_ * R_ - (q - zc) ** 2))
        m.b(0, y + .02, z + q, 2 * hw, .035, .035, INK, skip='EWS')


def place_sets(m, lv, poly, spots, used, cols, z):
    n = 0
    for kind, x, y, rz in spots:
        w, d = {'4': (1.75, 1.75), '8': (3.3, 2.0), 'b': (2.1, 1.36)}[kind]
        if fits(x, y, w, d, rz, poly, .12, cols + used, .05):
            fn = {'4': set4, '8': lambda: set4(3.0, 8), 'b': booth}[kind]
            m.stamp(piece('set' + kind, fn), x, y, z, rz)
            s, c = abs(math.sin(rz)), abs(math.cos(rz))
            W, D = w * c + d * s, w * s + d * c
            used.append((x - W / 2, y - D / 2, x + W / 2, y + D / 2))
            n += 1
    return n


def build():
    R = Room('room_FOX', cells(), 1024, 1.6, .5)
    # ---------------- second floor: open front to the gallery, long bar at the back
    u = UNIT['SF-013']
    poly, z, h = u['polygon'], FLOOR['SF'] + UP, 2.96
    cols = columns_in('SF', poly)
    m = RB()
    bar(m, -4.6, 4.6, 38.6, z, h)
    used = [(-5.0, 37.3, 5.0, 40.4)]
    spots = [('b', -7.2 if i < 4 else 7.0, 32.6 + (i % 4) * 1.42, 0) for i in range(8)]
    spots += [('4', x, y, 0) for y in (32.6, 34.9) for x in (-4.3, -2.1, 2.1, 4.3)] + [('4', 0, 32.6, 0)]
    n = place_sets(m, 'SF', poly, spots, used, cols, z)
    for x in (-4.3, -2.1, 0, 2.1, 4.3):
        for y in (32.6, 34.9):
            pendant(m, x, y, z + h, .75)
    m.b(1.15, 31.3, z, .7, .45, 1.10, WALNUT, skip='B')           # host stand with a chalk board
    m.cb(1.15, 31.05, z + .35, .55, .03, .65, 'board', faces='S', side=INK)
    R.node('unit_SF-013_dress', m, dict(unit='SF-013'))
    # ---------------- third floor: tanks, L of bar, tables along the arched windows
    u = UNIT['TF-009']
    poly, z = u['polygon'], FLOOR['TF'] + UP
    cols = columns_in('TF', poly)
    m = RB()
    pit = 16 / 6.1                                                 # the shell's window spacing (kit_interior.fox_wall_tf)
    for i in range(6):
        x = (i - 2.5) * pit
        y = 25.40 + .21
        m.cq((x + .75, y, z + .12), (x - .75, y, z + .12), (x - .75, y, z + 2.67), (x + .75, y, z + 2.67), 'arch')
    for i in range(7):                                             # brick piers between the windows
        x = max(-7.55, min(7.42, (i - 3) * pit))
        w = .95 if 0 < i < 6 else .75
        m.cb(x, 25.60, z, w, .10, 2.94, 'brick', faces='N', side='#5a3528', skip='BS', u=(0, .45), v=(0, 1))
    bar(m, -3.6, 5.4, 36.6, z, 2.96, back=1.45, taps=12)
    used = [(-4.0, 35.3, 5.8, 38.3), (-5.6, 38.4, 5.4, 42.6)]
    # tank gallery behind the bar on a low plinth with a steel rail
    m.b(0, 40.55, z, 9.4, 2.5, .12, '#5a5f64', skip='B')
    T = [(-3.45 + i * 2.3, 40.6) for i in range(4)]
    m.tube([(-3.45, 40.6, z + 2.62), (3.45, 40.6, z + 2.62)], .045, 'copper', n=8)
    for x, y in T:
        m.b(x, y, z + 2.54, .05, .05, .08, '#c9ccd0', skip='TB')
    spots = [('b', -6.6 + i * 2.62, 26.55, 0) for i in range(6)]
    spots += [('4', x, y, 0) for y in (29.4, 31.8) for x in (-4.4, -2.1, .2, 2.5, 4.8)] + [('8', 5.2, 33.9, 0)]
    n += place_sets(m, 'TF', poly, spots, used, cols, z)
    for y in (29.4, 31.8):
        for x in (-4.4, -2.1, .2, 2.5, 4.8):
            pendant(m, x, y, z + 2.95, .72)
    for i in range(6):
        pendant(m, -2.8 + i * 1.5, 36.35, z + 2.95, .62, '#26282a', .14)
    R.node('unit_TF-009_dress', m, dict(unit='TF-009'))
    for i, (x, y) in enumerate(T):
        t = RB()
        t.stamp(piece('tank', tank), x, y, z + .125)
        R.node(f'asset_brewtank_{i + 1}', t, dict(unit='TF-009', label=f'Brewing tank {i + 1} (assumed)'))
    # ---------------- fourth floor: tall room behind the half-round window
    u = UNIT['4F-002']
    poly, z, h = u['polygon'], FLOOR['4F'] + UP, 5.25
    cols = columns_in('4F', poly)
    m = RB()
    big_window(m, FLOOR['4F'])
    for x in (-7.35, 7.15):                                        # brick returns beside the window
        m.cb(x, 25.60, z, .55, .10, 2.6, 'brick', faces='N', side='#5a3528', skip='BS', u=(0, .3))
        m.cb(x, 25.60, z + 2.6, .55, .10, 2.6, 'brick', faces='N', side='#5a3528', skip='BS', u=(0, .3))
    bar(m, -3.2, 3.2, 38.4, z, 2.96, back=1.5, taps=6)
    m.b(0, 40.0, z + 2.96, 6.6, .16, .10, INK)
    used = [(-3.6, 37.1, 3.6, 40.2)]
    spots = [('8', x, y, 0) for y in (28.2, 31.2, 34.2) for x in (-5.6, 0, 5.4)] + [('8', x, y, 0) for y in (28.2, 31.2, 34.2) for x in (-2.0, 2.0)]
    spots += [('b', -6.4, 38.0, PI / 2), ('b', 6.2, 38.0, PI / 2), ('4', -5.4, 40.6, 0), ('4', 5.2, 40.6, 0)]
    n += place_sets(m, '4F', poly, spots, used, cols, z)
    for j, y in enumerate((27.4, 29.9, 32.4, 34.9)):               # festoon lines
        P0 = [(-7.6 + i * 15.0 / 12, y, z + 4.3 - .55 * (1 - ((i - 6) / 6) ** 2) * (1 if (i % 6) else 0) - .10) for i in range(13)]
        m.tube(P0, .012, 'A', n=3, color=INK, caps=False)
        for q in P0[1:-1]:
            m.glow(q[0], q[1], q[2] - .13, .08, .08, .11, 'warm')
    for x in (-5.6, 0, 5.4):
        m.tube([(x - 1.2, 31.2, z + h - .35), (x + 1.2, 31.2, z + h - .35)], .05, 'copper', n=8)
        for o in (-1.0, 0, 1.0):
            pendant(m, x + o, 31.2, z + h - .35, 2.0)
    for i in range(3):
        m.cb(-7.84 + .03, 29.0 + i * 2.6, z + 1.3, .04, 1.0, 1.5, 'board', faces='E', side=INK, skip='W')
    R.node('unit_4F-002_dress', m, dict(unit='4F-002'))
    print('table groups', n)
    return R


ZT, Z4, ZS = FLOOR['TF'], FLOOR['4F'], FLOOR['SF']
S_ = dict(size=(960, 600), samples=44, exposure=.7)
VIEWS = {
    'tf': dict(eye=(-7.0, 28.6, ZT + 1.65), at=(3.5, 37.5, ZT + 1.3), lens=18, levels=('TF',), lamps=[(0, 32, ZT + 2.9, 12, 10, 420), (0, 40.6, ZT + 2.9, 9, 2, 140)], **S_),
    'tf_arches': dict(eye=(6.4, 34.4, ZT + 1.65), at=(-2.5, 25.6, ZT + 1.2), lens=18, levels=('TF',), lamps=[(0, 32, ZT + 2.9, 12, 10, 420)], **S_),
    'l4': dict(eye=(6.8, 36.6, Z4 + 1.7), at=(-2.0, 26.0, Z4 + 2.2), lens=17, levels=('4F',), lamps=[(0, 32, Z4 + 5.1, 13, 12, 800)], **S_),
    'sf': dict(eye=(-6.6, 29.0, ZS + 1.65), at=(1.2, 37.0, ZS + 1.2), lens=18, levels=('SF',), lamps=[(0, 34, ZS + 2.9, 14, 8, 420)], **S_),
}
