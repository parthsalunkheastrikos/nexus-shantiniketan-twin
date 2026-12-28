"""Anchor stores: Westside, Lifestyle, H&M, Zudio, MAX, Trends, Style Union, Home Centre, Hamleys.

Seen: Lifestyle UG (int17: brick wall fixtures, denim shelves, mannequin podium, alarm gates) and MAX (int19: white shop, red and
white plinths, dense rails). The others are plausible fit-outs in each chain's usual colours, dense near the shopfront and sparse
behind. Style Union is not in the brief, but the shell leaves it empty because it is an anchor, so it gets rails too."""
from . import paint as P
from .kit import *            # noqa: F401,F403

INK, STEEL, WHITE_ = '#17181a', '#b9bdc0', '#efeeea'


def cells():
    C, S = P.clothes, P.shelf
    return {
        'men': (C, 256, 128, 1, ('#27466b', '#d8d4cc', '#5e6b58', '#2b2c30', '#8a6a4a', '#7a2a2c')), 'women': (C, 256, 128, 2, ('#c9647a', '#e8d9c8', '#3f6f74', '#d99a3f', '#7a4a78', '#f0ece4')),
        'kids': (C, 256, 128, 3, ('#e0483a', '#f2c230', '#3f8fd0', '#5fae5a', '#f4f1ea', '#f08ab0'), 3, .74), 'ethnic': (C, 256, 128, 4, ('#a3243a', '#d98a1f', '#1f6b62', '#5a2a6b', '#e8c98a', '#c9485a'), 3, .95),
        'black': (C, 256, 128, 5, ('#1d1e21', '#3a3b40', '#d9d5cc', '#6b6660', '#b9a88c'), 5), 'denim': (P.folded, 192, 192, 1, 5, 4),
        'knit': (P.folded, 192, 192, 2, 5, 4, ('#c9b49a', '#8f3a34', '#e9e4da', '#5f7a6a', '#d9a23f', '#34445c'), '#e3ded4', '#cfc8bb'),
        'shoes': (S, 192, 128, 'home', 4, 7), 'beauty': (S, 192, 128, 'beauty', 4, 8, '#f3efe9', '#ffffff', .25), 'home': (S, 256, 160, 'home', 4, 9, '#cbb596', '#a47c54'),
        'toys1': (S, 256, 160, 'toys', 4, 10, '#b3202a', '#f4efe6'), 'toys2': (S, 256, 160, 'toys', 4, 21, '#b3202a', '#f4efe6'), 'plush': (P.plush, 192, 128, 3), 'brick': (P.brick, 128, 128, '#8d5a44', '#5f5048', 10, 5),
        'wood': (P.wood, 128, 64), 'look1': (P.poster, 96, 144, '#d9cfc0', '#8a5f45', 11, .5, '#efeeea'), 'look2': (P.poster, 96, 144, '#e8b7a0', '#a33a4a', 12, .5, '#efeeea'),
        'rug1': (P.carpet, 96, 96, 4, '#d9cdb8', ('#8a5f45', '#5d6f7a', '#b77a55')), 'rug2': (P.tiles, 96, 96, '#5d6f7a', '#dcd6c8', 6, 6, 6, False),
        'red': (P.fascia, 64, 64, '#c8201f', '#a81a1a', 'plain', .5),
    }


# ------------------------------------------------------------------ fixtures; front faces -y, floor at 0
def bay(cell, low, back='#d8cdbb', brick=False, w=2.4):
    """Wall bay: hanging rail over a second rail or folded shelves, lit pelmet on top."""
    m = RB('bay')
    h = 2.45
    if brick:
        m.cq((-w / 2, -.02, 0), (w / 2, -.02, 0), (w / 2, -.02, h), (-w / 2, -.02, h), 'brick', u=(0, 1), v=(0, 1))
    else:
        m.add([(-w / 2, -.02, 0), (w / 2, -.02, 0), (w / 2, -.02, h), (-w / 2, -.02, h)], [(0, 1, 2, 3)], 'A', color=back)
    for s in (-1, 1):
        m.b(s * (w / 2 - .02), -.24, 0, .04, .44, h, INK if brick else back, skip='BN')
    m.b(0, -.24, h - .16, w, .46, .10, INK if brick else back, skip='N')
    m.glow(0, -.40, h - .175, w - .2, .05, .015, 'shop', skip='T')
    top = low in ('denim', 'knit', 'shoes')
    m.cb(0, -.26, 1.24, w - .14, .40, 1.0, cell, faces='S', side='#8a857c', skip='NB')
    if top:
        m.cq((-w / 2 + .05, -.40, .12), (w / 2 - .05, -.40, .12), (w / 2 - .05, -.40, 1.16), (-w / 2 + .05, -.40, 1.16), low)
        m.b(0, -.22, 1.16, w - .08, .40, .03, back, skip='BN')
    else:
        m.cb(0, -.26, .10, w - .14, .40, 1.0, low, faces='S', side='#8a857c', skip='NB', u=(1, 0))
    m.b(0, -.22, 0, w, .42, .10, INK, skip='BN')
    return m


def rail(cell, w=1.5, frame=INK, u=(0, .7)):
    """Straight rail, garments on both faces."""
    m = RB('rail')
    m.cb(0, 0, .44, w, .44, 1.0, cell, faces='SN', side='#6d6a66', skip='B', u=u)
    for s in (-1, 1):
        x = s * (w / 2 + .05)
        m.b(x, 0, .05, .03, .03, 1.45, frame, skip='BT')
        m.b(x, 0, .03, .05, .56, .04, frame, skip='B')
    m.b(0, 0, 1.48, w + .13, .03, .03, frame)
    return m


def fourway(cell, frame=STEEL):
    m = RB('fourway')
    for i, u in enumerate(((0, .3), (.35, .65))):
        w, d = (1.25, .42) if i == 0 else (.42, 1.25)
        m.cb(0, 0, .52 - .06 * i, w, d, .92, cell, faces='SN' if i == 0 else 'EW', side='#75716b', skip='B', u=u)
    m.b(0, 0, .03, .05, .05, 1.5, frame, skip='B')
    m.b(0, 0, 0, .9, .06, .04, frame, skip='B')
    m.b(0, 0, 0, .06, .9, .04, frame, skip='B')
    return m


def table(cols, top='#c9a578', leg=INK, w=1.7, d=.95):
    """Nested display table with folded stacks."""
    m = RB('table')
    m.cb(0, 0, .74, w, d, .05, 'wood', faces='T', side=top, color='#ffffff')
    for s in (-1, 1):
        m.b(s * (w / 2 - .06), 0, 0, .05, d - .1, .74, leg, skip='BT')
    r = rnd('tb', cols[0])
    for i in range(5):
        for j in (-1, 1):
            m.b(-w / 2 + .19 + i * .33, j * .23, .79, .27, .34, r.uniform(.06, .20), cols[(i + (j > 0) * 2) % len(cols)], skip='B')
    return m


def podium(people, base=WHITE_, stripe=None, w=None):
    """Plinth with mannequins; people: (colour, legs, dress)."""
    m = RB('podium')
    n = len(people)
    w = w or .85 * n + .3
    m.b(0, 0, 0, w, 1.1, .13, stripe or base, skip='B')
    m.b(0, 0, .13, w, 1.1, .13, base, skip='B')
    for i, (c, l, dr) in enumerate(people):
        k = piece(('mq', c, l, dr), lambda: mannequin(c, l, dress=dr))
        m.stamp(k, -w / 2 + (i + .5) * w / n, .12 * (-1) ** i, .26, .25 * (-1) ** i)
    return m


def gates(color='#c9402f'):
    """Pair of article-surveillance posts with a poster panel (int17, int19)."""
    m = RB('gate')
    m.b(0, 0, 0, .10, .46, .10, INK, skip='B')
    m.cb(0, 0, .10, .05, .40, 1.45, 'red', faces='EW', side=STEEL, color='#ffffff' if color is None else color)
    return m


def cashdesk(w, color, back):
    m = RB('cash')
    m.b(0, 0, 0, w, .7, 1.0, color, skip='B')
    m.b(0, -.02, 1.0, w + .06, .8, .05, WHITE_)
    m.glow(0, -.356, .12, w - .2, .01, .03, 'shop', skip='N')
    for i in range(max(2, int(w / 1.3))):
        x = -w / 2 + (i + .5) * w / max(2, int(w / 1.3))
        m.b(x, .1, 1.05, .34, .06, .28, INK, skip='B')
    m.b(0, 1.75, 0, w + .4, .10, 2.5, back, skip='B')
    m.glow(0, 1.69, 2.38, w, .02, .04, 'shop', skip='N')
    return m


# ------------------------------------------------------------------ store layout
def escalator_boxes(level):
    """In-store escalators (drawn by the shell) and the openings above their lower flights."""
    out = []
    ids = list(LEVEL)
    below = ids[ids.index(level) - 1] if ids.index(level) else None
    for a in AREA.values():
        if a['kind'] == 'escalator' and a['level'] in (level, below) and '-T' in a['id'] and 'TRAV' not in a['id']:
            xs, ys = [p[0] for p in a['polygon']], [p[1] for p in a['polygon']]
            out.append((min(xs) - 1.6, min(ys) - 1.6, max(xs) + 1.6, max(ys) + 1.6))
    return out


def layout(uid, bays, floor, people, base, stripe, desk, wood='#c9a578', grid=(2.55, 2.35), gate=None, seed=0, reach=(17, 30)):
    """Fashion store: podiums and gates at the entrance, rails and tables behind, wall bays round the perimeter."""
    u = UNIT[uid]
    lv, poly = u['level'], ccw(u['polygon'])
    z = FLOOR[lv] + UP
    cols = columns_in(lv, poly) + escalator_boxes(lv)
    F = [f for f in u['frontage'] if math.dist(*f) > 2.4] or u['frontage']
    depth = lambda p: min(edge_dist(p, [f[0], f[1]]) for f in u['frontage'])
    m, used = RB(), []
    r = rnd(uid, seed)

    def ok(x, y, w, d, rz, gap=.0, clear=.12):
        if not fits(x, y, w, d, rz, poly, clear, cols + used, gap):
            return False
        s, c = abs(math.sin(rz)), abs(math.cos(rz))
        W, D = w * c + d * s, w * s + d * c
        used.append((x - W / 2, y - D / 2, x + W / 2, y + D / 2))
        return True

    # MAX and Westside (first floor) have 1.6-1.9 m deep window displays in the level GLB: start behind them
    deep = uid in ('FF-011', 'FF-112')
    # entrance: 1.9 m behind the shell's window displays
    F = sorted(F, key=lambda f: -math.dist(*f))
    for k, f in enumerate(F[:2]):
        o, w, rz = frame(*f, poly)
        R = rotz(rz)
        loc = lambda x, y: (float((R @ np.array([x, y, 0]))[0] + o[0]), float((R @ np.array([x, y, 0]))[1] + o[1]))
        n = max(1, int(w / 5.2)) if k == 0 else 1
        for i in range(n):
            x = w * (i + .5) / n
            grp = people[i % len(people)]
            c = loc(x + r.uniform(-.3, .3), 2.6)
            if ok(*c, .85 * len(grp) + .3, 1.1, rz, .3):
                m.stamp(piece(('pod', uid, i % len(people)), lambda: podium(grp, base, stripe)), *c, z, rz)
        for i in range(min(7, int(w / 2.0))):
            c = loc(w * (i + .5) / min(7, max(1, int(w / 2.0))), 2.2 if deep else 1.15)
            if gate and fits(*c, .1, .5, rz, poly, .05, cols + used):
                m.stamp(piece(('gate', gate), lambda: gates(gate)), *c, z, rz)
    # wall bays
    nb = 0
    for i in range(len(poly)):
        a, b = np.array(poly[i]), np.array(poly[(i + 1) % len(poly)])
        l = float(np.linalg.norm(b - a))
        if l < 2.8 or any(edge_dist(tuple((a + b) / 2), [f[0], f[1]]) < .3 for f in u['frontage']):
            continue
        d = (b - a) / l
        nr = np.array([-d[1], d[0]])
        n = int((l - .3) / 2.44)
        for j in range(n):
            c = a + d * (l * (j + .5) / n) + nr * .12
            dp = depth(tuple(c))
            if dp < (3.2 if deep else 1.2) or dp > reach[1] + 6 or (dp > reach[0] + 6 and j % 3):
                continue
            q = c + nr * .30
            rz = math.atan2(-d[1], -d[0])
            if fits(*q, 2.4, .40, rz, poly, .05, cols + used, .02):
                k = bays[(nb // 3) % len(bays)]
                m.stamp(piece(('bay', k), lambda: bay(*k)), c[0], c[1], z, rz)
                e = np.abs(d) * 1.2 + np.abs(nr) * .75
                used.append((q[0] - e[0], q[1] - e[1], q[0] + e[0], q[1] + e[1]))
                nb += 1
    # cash desk half way in
    o, w, rz = frame(*F[0], poly)
    R = rotz(rz)
    for dy in (10.5, 12.5, 8.5, 14.5, 7):
        hit = False
        for fx in (.72, .30, .5, .85, .15):
            c = (R @ np.array([w * fx, dy, 0]))[:2] + o
            if ok(float(c[0]), float(c[1]) , 3.6, 4.2, rz, .25):
                m.stamp(cashdesk(3.2, *desk), float(c[0]), float(c[1]), z, rz)
                hit = True
                break
        if hit:
            break
    # floor fixtures on a grid parallel to the main frontage
    xs = [float(((np.array(p) - o) @ R[:2, :2])[0]) for p in poly]
    ys = [float(((np.array(p) - o) @ R[:2, :2])[1]) for p in poly]
    nf = 0
    gx, gy = grid
    j = 0
    y = 4.9
    while y < max(ys) - 1:
        i = 0
        x = min(xs) + 1.7
        while x < max(xs) - 1:
            c = (R @ np.array([x, y, 0]))[:2] + o
            c = (float(c[0]), float(c[1]))
            dp = depth(c)
            aisle = abs(((x - w / 2) / gx) % 4 - 2) < .5
            if not aisle and dp > 3.6 and (dp < reach[0] or (dp < reach[1] and (i + j) % 3 == 0) or (i + 2 * j) % 7 == 0):
                k = floor[(i // 2 + j) % len(floor)]
                kind, arg = k[0], k[1:]
                size = dict(rail=(1.68, .60), four=(1.3, 1.3), table=(1.75, 1.0))[kind]
                if ok(*c, *size, rz, .32):
                    fn = dict(rail=lambda: rail(*arg), four=lambda: fourway(*arg), table=lambda: table(arg[0], wood))[kind]
                    m.stamp(piece((k, wood), fn), *c, z, rz + (PI if (i + j) % 2 else 0))
                    nf += 1
            x += gx
            i += 1
        y += gy
        j += 1
    print(f'  {uid} {u["name"]}: {nf} floor fixtures, {nb} wall bays, {m.tris()} tris')
    return m


# ------------------------------------------------------------------ Home Centre
def sofa(c, w=2.1, cushion='#d9a23f'):
    m = RB('sofa')
    m.b(0, 0, .12, w, .90, .26, c, bevel=.04)
    n = 3 if w > 1.6 else 1
    iw = (w - .36) / n
    for i in range(n):
        x = -w / 2 + .18 + (i + .5) * iw
        m.b(x, -.06, .38, iw - .02, .70, .13, c, skip='B')
        m.b(x, .30, .48, iw - .02, .20, .42, c, skip='B')
    for s in (-1, 1):
        m.b(s * (w / 2 - .09), 0, .38, .18, .90, .24, c, skip='B')
        m.b(s * (w / 2 - .2), -.36, 0, .05, .05, .12, INK, skip='BT')
    m.b(-w / 2 + .42, .12, .52, .40, .14, .38, cushion, rz=.2)
    return m


def bed(c, head='#7a5a41'):
    m = RB('bed')
    m.b(0, 0, .10, 1.75, 2.05, .24, head, skip='B')
    m.b(0, 0, .34, 1.68, 1.98, .20, '#f1efe9', skip='B')
    m.b(0, -.32, .54, 1.74, 1.36, .07, c, skip='B')
    m.b(0, -.32, .30, 1.78, 1.38, .26, c, skip='TB')
    m.b(0, 1.06, 0, 1.85, .10, 1.15, head, skip='B')
    for s in (-1, 1):
        m.b(s * .42, .72, .54, .66, .42, .13, '#ffffff', bevel=.04)
        m.b(s * 1.22, .80, 0, .46, .42, .48, head, skip='B')
        m.cyl(s * 1.22, .80, .48, .03, .24, 'A', n=6, color='#c9a45a', caps='')
        m.lathe([(.16, .70), (.11, .96)], 'A', n=10, x=s * 1.22, y=.80, color='#f3e4c4')
        m.glow(s * 1.22, .80, .74, .08, .08, .10, 'warm')
    return m


def dining(c='#8a6243', seat='#5d6f7a'):
    m = RB('dining')
    m.cb(0, 0, .72, 1.8, .95, .05, 'wood', faces='T', side=c)
    for sx in (-1, 1):
        for sy in (-1, 1):
            m.b(sx * .80, sy * .38, 0, .06, .06, .72, c, skip='BT')
    for i in (-1, 0, 1):
        for s in (-1, 1):
            x, y = i * .55, s * .70
            m.b(x, y, .42, .42, .42, .06, seat)
            m.b(x, y + s * .20, .48, .42, .04, .46, seat, skip='B')
            for a in (-.17, .17):
                m.b(x + a, y - s * .16, 0, .035, .035, .42, c, skip='BT')
                m.b(x + a, y + s * .18, 0, .035, .035, .42, c, skip='BT')
    m.lathe([(.05, .77), (.10, .86), (.06, .98), (.03, 1.02)], 'A', n=8, color='#5f7a6a')
    return m


def floorlamp():
    m = RB('lamp')
    m.cyl(0, 0, 0, .16, .02, 'A', n=10, color=INK, caps='T')
    m.b(0, 0, .02, .025, .025, 1.45, INK, skip='TB')
    m.lathe([(.23, 1.40), (.16, 1.72)], 'A', n=12, color='#f1e2c2')
    m.lathe([(.225, 1.40), (.155, 1.72)], 'A', n=12, color='#f1e2c2', flip=True)
    m.glow(0, 0, 1.50, .10, .10, .12, 'warm')
    return m


def home_centre(uid='SF-027'):
    """Open room sets behind the frontage: living, bedroom, dining, separated by low coloured walls."""
    u = UNIT[uid]
    poly = ccw(u['polygon'])
    z = FLOOR[u['level']] + UP
    cols = columns_in(u['level'], poly)
    m, used = RB(), []
    o, w, rz0 = frame(*u['frontage'][0], poly)
    R = rotz(rz0)
    walls = ('#5f7a6a', '#c9b79c', '#34445c', '#b77a55', '#d9d2c4', '#7a3f3a')
    n = 0
    for j in range(5):
        for i in range(4 if j < 3 else 6):
            x, y = 1.9 + i * 6.2 - (6.2 if j >= 3 else 0), 4.4 + j * 5.6
            if j > 2 and (i + j) % 2:
                continue
            c = (R @ np.array([x + 1.0, y, 0]))[:2] + o
            if not fits(float(c[0]), float(c[1]), 5.2, 4.2, rz0, poly, .5, cols + used, .1):
                c = (R @ np.array([x + 2.0, y + .8, 0]))[:2] + o
                if not fits(float(c[0]), float(c[1]), 5.2, 4.2, rz0, poly, .3, cols + used, .0):
                    continue
            c = (float(c[0]), float(c[1]))
            s, k = abs(math.sin(rz0)), abs(math.cos(rz0))
            used.append((c[0] - (2.6 * k + 2.1 * s), c[1] - (2.6 * s + 2.1 * k), c[0] + (2.6 * k + 2.1 * s), c[1] + (2.6 * s + 2.1 * k)))
            t = RB()
            col = walls[n % 6]
            t.b(0, 2.0, 0, 5.1, .10, 2.35, col, skip='B')
            t.cb(-1.4 if n % 2 else 1.2, 1.94, 1.15, .7, .03, .95, 'look1' if n % 2 else 'look2', faces='S', side=WHITE_)
            kind = n % 3
            t.add([(-1.9, -1.5, .008), (1.5, -1.5, .008), (1.5, .9, .008), (-1.9, .9, .008)], [(0, 1, 2, 3)], 'A',
                  uvs=[RB.atlas.uv('rug1' if n % 2 else 'rug2', *q) for q in ((0, 0), (1, 0), (1, 1), (0, 1))], raw=True)
            if kind == 0:
                sc = ('#7a7f86', '#a34e3c', '#c9b79c')[(n // 3) % 3]
                t.stamp(piece(('sofa', sc), lambda: sofa(sc)), -.2, 1.2, 0)
                t.stamp(piece(('arm', sc), lambda: sofa(sc, .95, '#5f7a6a')), 1.75, -.5, 0, -PI / 2)
                t.cb(-.2, -.35, .30, 1.1, .6, .06, 'wood', faces='T', side='#8a6243')
                for a in (-.45, .45):
                    t.b(-.2 + a, -.35, 0, .05, .5, .30, INK, skip='BT')
                t.stamp(piece('fl', floorlamp), -1.75, 1.35, 0)
            elif kind == 1:
                bc = ('#5d6f7a', '#c98a7a', '#8a9a86')[(n // 3) % 3]
                t.stamp(piece(('bed', bc), lambda: bed(bc)), -.2, .75, 0)
                t.cb(2.15, .9, 0, .9, .5, 2.0, 'home', faces='S', side='#a47c54', skip='B', u=(0, .4))
            else:
                t.stamp(piece('din', dining), -.2, -.1, 0)
                t.cb(-.2, 1.62, 0, 2.0, .45, .85, 'wood', faces='S', side='#8a6243', skip='B')
                t.b(-.2, -.1, 1.95, .02, .02, 1.0, INK, skip='TB')
                t.lathe([(.30, 1.72), (.06, 1.95)], 'A', n=12, x=-.2, y=-.1, color='#c9a45a')
                t.glow(-.2, -.1, 1.74, .2, .2, .02, 'warm', skip='T')
            m.stamp(t, *c, z, rz0)
            n += 1
    k = 0                                                          # accessories along the walls
    for i in range(len(poly)):
        a, b = np.array(poly[i]), np.array(poly[(i + 1) % len(poly)])
        l = float(np.linalg.norm(b - a))
        if l < 4 or edge_dist(tuple((a + b) / 2), list(u['frontage'][0])) < .5:
            continue
        d = (b - a) / l
        nr = np.array([-d[1], d[0]])
        for j in range(int(l / 2.6)):
            c = a + d * (j + .5) * 2.6 + nr * .32
            rz = math.atan2(-d[1], -d[0])
            if edge_dist(tuple(c), list(u['frontage'][0])) < 26 and fits(float(c[0]), float(c[1]), 2.4, .4, rz, poly, .05, cols + used, .3):
                m.cb(float(c[0]), float(c[1]), z, 2.4, .40, 2.1, 'home', faces='S', side='#a47c54', skip='BN', rz=rz)
                k += 1
    print(f'  {uid} Home Centre: {n} room sets, {k} shelf bays, {m.tris()} tris')
    return m


# ------------------------------------------------------------------ Hamleys
def bear(s=1.0, c='#b5803f', c2='#e6c794'):
    """Giant sitting teddy."""
    m = RB('bear')
    m.ellipsoid(0, 0, .62, .46, .40, .55, 'A', n=12, m=8, color=c)
    m.ellipsoid(0, -.30, .60, .30, .16, .38, 'A', n=10, m=6, color=c2)
    m.ellipsoid(0, -.04, 1.42, .38, .34, .35, 'A', n=12, m=8, color=c)
    m.ellipsoid(0, -.34, 1.34, .17, .12, .13, 'A', n=8, m=5, color=c2)
    m.ellipsoid(0, -.45, 1.39, .055, .04, .04, 'A', n=6, m=4, color=INK)
    for s_ in (-1, 1):
        m.ellipsoid(s_ * .29, .02, 1.72, .13, .07, .13, 'A', n=8, m=5, color=c)
        m.ellipsoid(s_ * .14, -.34, 1.50, .035, .03, .04, 'A', n=6, m=4, color=INK)
        m.ellipsoid(s_ * .50, -.16, .82, .15, .16, .36, 'A', n=8, m=5, color=c)
        m.ellipsoid(s_ * .30, -.52, .20, .19, .40, .19, 'A', n=8, m=6, color=c)
        m.ellipsoid(s_ * .30, -.90, .22, .14, .05, .15, 'A', n=8, m=4, color=c2)
    m.b(0, -.33, 1.06, .34, .08, .14, '#b3202a')
    out = RB()
    out.stamp(m, 0, 0, 0, 0, s)
    return out


def toy_gondola(k):
    m = RB('toy')
    c = 'toys1' if k else 'toys2'
    m.b(0, 0, 0, 2.4, .95, .14, '#7a1519', skip='B')
    m.cb(0, 0, .14, 2.4, .80, 1.30, c, faces='SN', side='#b3202a', skip='B')
    m.b(0, 0, 1.44, 2.5, .95, .06, '#f4efe6')
    m.cb(0, 0, 1.50, 1.9, .55, .34, 'plush', faces='SN', side='#d9622f', skip='B', v=(.2, .7))
    return m


def hamleys(uid='TF-007'):
    u = UNIT[uid]
    poly = ccw(u['polygon'])
    z = FLOOR['TF'] + UP
    cols = columns_in('TF', poly)
    m, used = RB(), []
    red, cream, gold = '#b3202a', '#f4efe6', '#d9a23f'

    def ok(x, y, w, d, rz=0.0, gap=.0, clear=.15):
        if not fits(x, y, w, d, rz, poly, clear, cols + used, gap):
            return False
        s, c = abs(math.sin(rz)), abs(math.cos(rz))
        W, D = w * c + d * s, w * s + d * c
        used.append((x - W / 2, y - D / 2, x + W / 2, y + D / 2))
        return True
    # entrance side (west front, e = -9): toy-soldier posts, bear on a round stage, plush drums
    if ok(-5.6, -27.1, 2.9, 2.9):
        m.cyl(-5.6, -27.1, z, 1.40, .22, 'A', n=24, color=red, caps='T')
        m.cyl(-5.6, -27.1, z + .22, 1.15, .14, 'A', n=24, color=cream, caps='T')
        for i in range(24):
            a = i * 2 * PI / 24
            m.glow(-5.6 + 1.405 * math.cos(a), -27.1 + 1.405 * math.sin(a), z + .09, .05, .05, .05, 'warm')
        m.stamp(bear(1.15), -5.6, -27.1, z + .36, -PI / 2)
    for y in (-24.6, -29.8):
        if ok(-7.7, y, .6, .6):
            for z0, r0, h0, c0 in ((0, .24, .12, INK), (.12, .15, .62, '#1f2a44'), (.74, .20, .52, red), (1.26, .13, .24, '#e9c6a4'), (1.50, .17, .34, INK)):
                m.cyl(-7.7, y, z + z0, r0, h0, 'A', n=10, color=c0, caps='T')
            m.b(-7.92, y, z + .95, .02, .07, .05, gold)
    for x, y in ((-2.6, -25.2), (-2.6, -29.2), (.2, -27.2)):
        if ok(x, y, 1.25, 1.25, 0, .3):
            m.lathe([(.55, 0), (.60, .10), (.60, .62), (.64, .70)], 'A', n=16, x=x, y=y, z=z, color=red)
            m.poly([(x + .6 * math.cos(a), y + .6 * math.sin(a), z + .64) for a in np.linspace(0, 2 * PI, 17)[:-1]], 'A',
                   uvs=[RB.atlas.uv('plush', .5 + .32 * math.cos(a), .5 + .48 * math.sin(a)) for a in np.linspace(0, 2 * PI, 17)[:-1]], raw=True)
            for i in range(5):
                a = i * 1.26
                c = ('#ff8ab5', '#ffd23f', '#5ac8fa', '#8ae05a', '#c08aff')[i]
                m.ellipsoid(x + .30 * math.cos(a), y + .30 * math.sin(a), z + .74, .16, .16, .15, 'A', n=7, m=5, color=c)
                m.ellipsoid(x + .30 * math.cos(a), y + .30 * math.sin(a), z + .92, .10, .10, .10, 'A', n=6, m=4, color=c)
    # train table
    if ok(3.6, -30.2, 2.7, 1.7, 0, .3):
        m.b(3.6, -30.2, z, 2.5, 1.5, .55, red, skip='B')
        m.b(3.6, -30.2, z + .55, 2.6, 1.6, .05, '#5f9a3f')
        t = [(3.6 + .98 * math.cos(a), -30.2 + .52 * math.sin(a), z + .625) for a in np.linspace(0, 2 * PI, 25)[:-1]]
        m.tube(t, .035, 'A', n=4, closed=True, color='#6b4a33')
        for i in range(4):
            a = .6 + i * .27
            m.b(3.6 + .98 * math.cos(a), -30.2 + .52 * math.sin(a), z + .65, .15, .20, .15 + .06 * (i == 0), ('#b3202a', '#2f6fb0', '#d9a23f', '#3f8f4a')[i], rz=math.atan2(.52 * math.cos(a), -.98 * math.sin(a)) + PI / 2)
        m.lathe([(.22, .60), (.10, .85), (0, .95)], 'A', n=8, x=3.6, y=-30.2, z=z, color='#79ad45')
    # aisles of toy gondolas, then sparse
    k = 0
    for y in (-33.2, -35.6, -38.0, -40.4):
        for x in np.arange(-14.6, 15.5, 2.9):
            if (x < 6 or k % 2 == 0) and ok(float(x), y, 2.5, .95, 0, .15, .45):
                m.stamp(piece(('tg', k % 2), lambda: toy_gondola(k % 2)), float(x), y, z)
            k += 1
    for x in (4.6, 7.0):
        for y in (-25.0, -27.4):
            if ok(x, y, .95, 2.4, 0, .2, .4):
                m.stamp(piece(('tg', 1), lambda: toy_gondola(1)), x, y, z, PI / 2)
    # wall shelves with a striped pelmet
    n = 0
    for i in range(len(poly)):
        a, b = np.array(poly[i]), np.array(poly[(i + 1) % len(poly)])
        l = float(np.linalg.norm(b - a))
        if l < 3 or any(edge_dist(tuple((a + b) / 2), list(f)) < .4 for f in u['frontage']):
            continue
        d = (b - a) / l
        nr = np.array([-d[1], d[0]])
        for j in range(int((l - .3) / 2.45)):
            c = a + d * (.15 + (j + .5) * 2.45) + nr * .32
            rz = math.atan2(-d[1], -d[0])
            if fits(float(c[0]), float(c[1]), 2.4, .42, rz, poly, .05, cols + used, .02):
                t = RB()
                t.cb(0, 0, 0, 2.4, .40, 2.05, ('toys1', 'plush', 'toys2')[n % 3], faces='S', side=red, skip='BN')
                for q in range(6):
                    t.b(-1.0 + q * .4, -.24, 2.05, .4, .10, .30, red if q % 2 else cream, skip='N')
                m.stamp(t, float(c[0]), float(c[1]), z, rz)
                n += 1
    if ok(-11.5, -34.9, 3.2, 1.6, 0, .1, .3):
        m.stamp(_till(red, cream), -11.5, -34.9, z)
    print(f'  {uid} Hamleys: {n} wall bays, {m.tris()} tris')
    return m


def _till(c, top):
    m = RB()
    m.b(0, 0, 0, 2.8, .7, 1.0, c, skip='B')
    m.b(0, 0, 1.0, 2.9, .8, .05, top)
    for x in (-.7, .7):
        m.b(x, .1, 1.05, .34, .06, .28, INK, skip='B')
    return m


# ------------------------------------------------------------------ the chains
M_ = lambda c, l='#33343c', d=False: (c, l, d)
JEANS, KNIT = ('#2f4d70', '#1f2a3c', '#4a6a8c', '#8a8d92'), ('#c9b49a', '#8f3a34', '#e9e4da', '#5f7a6a', '#d9a23f')
CHAINS = {
    # Lifestyle by level: menswear and denim (int17), womenswear, children and home
    'UG-001': dict(bays=[('men', 'denim', '#d8cdbb', True), ('black', 'denim', '#d8cdbb', True), ('men', 'men', '#8a5f45', False)], floor=[('rail', 'men'), ('table', JEANS), ('four', 'men'), ('rail', 'black')],
                   people=[[M_('#b8485a', '#1d1e21'), M_('#b03028', '#7a1f24'), M_('#e8e6e2', '#8f2430')], [M_('#1d1e21', '#2b3a52')], [M_('#e2b93a', '#33343c'), M_('#2b3a4b', '#8a6a4a')]],
                   base='#dcd9d2', stripe='#c9c5bd', desk=('#5a4a40', '#8d5a44'), wood='#8a6a4e', gate='#e8593f'),
    'FF-101': dict(bays=[('women', 'women', '#ece8e0', False), ('ethnic', 'ethnic', '#ece8e0', False), ('women', 'knit', '#ece8e0', False)], floor=[('rail', 'women'), ('four', 'ethnic'), ('rail', 'ethnic'), ('table', KNIT)],
                   people=[[M_('#a3243a', d=True), M_('#1f6b62', d=True)], [M_('#d98a1f', d=True), M_('#e8d9c8', '#33343c')]], base='#dcd9d2', stripe='#c9c5bd', desk=('#8a5f45', '#ece8e0'), gate='#e8593f'),
    'SF-001': dict(bays=[('kids', 'kids', '#ece8e0', False), ('kids', 'knit', '#ece8e0', False), ('women', 'shoes', '#ece8e0', False)], floor=[('rail', 'kids'), ('four', 'kids'), ('table', ('#e0483a', '#f2c230', '#3f8fd0', '#5fae5a')), ('rail', 'women')],
                   people=[[M_('#3f8fd0', '#33343c'), M_('#f2c230', d=True)], [M_('#e0483a', '#2f4d70')]], base='#dcd9d2', stripe='#c9c5bd', desk=('#8a5f45', '#ece8e0'), gate='#e8593f'),
    'UG-014': dict(bays=[('women', 'women', '#e9e3d8', False), ('ethnic', 'ethnic', '#e9e3d8', False), ('women', 'beauty', '#e9e3d8', False)], floor=[('rail', 'women', 1.5, '#b08d5a'), ('table', KNIT), ('rail', 'ethnic', 1.5, '#b08d5a'), ('four', 'women', '#b08d5a')],
                   people=[[M_('#e8d9c8', d=True), M_('#3f6f74', '#d8d4cc'), M_('#7a4a78', d=True)], [M_('#a3243a', d=True), M_('#d99a3f', d=True)]], base='#d9cdb8', stripe='#b98f63', desk=('#b98f63', '#e9e3d8')),
    'FF-112': dict(bays=[('men', 'knit', '#e9e3d8', False), ('kids', 'kids', '#e9e3d8', False), ('men', 'men', '#e9e3d8', False)], floor=[('rail', 'men', 1.5, '#b08d5a'), ('table', KNIT), ('four', 'kids', '#b08d5a'), ('rail', 'kids', 1.5, '#b08d5a')],
                   people=[[M_('#27466b', '#c9b49a'), M_('#d8d4cc', '#27466b')], [M_('#5e6b58', '#33343c'), M_('#e8d9c8', d=True)]], base='#d9cdb8', stripe='#b98f63', desk=('#b98f63', '#e9e3d8')),
    'UG-028': dict(bays=[('black', 'black', '#f1f0ec', False), ('women', 'women', '#f1f0ec', False), ('black', 'knit', '#f1f0ec', False)], floor=[('rail', 'black', 1.5, STEEL), ('rail', 'women', 1.5, STEEL), ('table', ('#1d1e21', '#d9d5cc', '#b9a88c', '#6b6660')), ('rail', 'black', 1.5, STEEL)],
                   people=[[M_('#1d1e21', '#1d1e21'), M_('#b9a88c', d=True), M_('#d9d5cc', '#3a3b40')], [M_('#b61f26', d=True), M_('#6b6660', '#1d1e21')]], base='#f1f0ec', stripe='#b61f26', desk=('#e9e7e3', '#b61f26'), wood='#e3ded4', grid=(2.7, 2.5)),
    'FF-023': dict(bays=[('black', 'women', '#f1f0ec', False), ('women', 'kids', '#f1f0ec', False), ('men', 'shoes', '#f1f0ec', False)], floor=[('rail', 'women'), ('rail', 'black'), ('rail', 'men'), ('four', 'kids', INK)],
                   people=[[M_('#f0ece4', '#1d1e21'), M_('#c9647a', d=True)], [M_('#1d1e21', '#5e6b58'), M_('#d99a3f', d=True)]], base='#1b1c1f', stripe='#efeeea', desk=('#1b1c1f', '#e3e0da'), grid=(2.45, 2.2)),
    'FF-011': dict(bays=[('women', 'women', '#f4f5f6', False), ('kids', 'kids', '#f4f5f6', False), ('men', 'denim', '#f4f5f6', False)], floor=[('rail', 'women', 1.5, STEEL), ('four', 'women'), ('table', ('#d99a3f', '#c9647a', '#e8d9c8', '#7a4a78')), ('rail', 'kids', 1.5, STEEL)],
                   people=[[M_('#9a2f2a', '#22324a'), M_('#b8303a', d=True)], [M_('#a33a5a', '#2f4d70'), M_('#c8252b', '#22324a')], [M_('#3f8fd0', '#33343c')]], base='#f4f5f6', stripe='#d8252b', desk=('#f1f1f1', '#2563b8'), wood='#e9e9e6', gate='#5a62c0', grid=(2.45, 2.2)),
    'SF-012': dict(bays=[('ethnic', 'ethnic', '#efe9e0', False), ('men', 'men', '#efe9e0', False), ('women', 'knit', '#efe9e0', False)], floor=[('rail', 'ethnic'), ('four', 'men'), ('rail', 'women'), ('table', KNIT)],
                   people=[[M_('#a3243a', d=True), M_('#1f6b62', d=True)], [M_('#27466b', '#33343c')]], base='#efe9e0', stripe='#c0282d', desk=('#c0282d', '#efe9e0')),
    'SF-014': dict(bays=[('women', 'women', '#e8e4dc', False), ('kids', 'kids', '#e8e4dc', False), ('men', 'knit', '#e8e4dc', False)], floor=[('rail', 'women'), ('rail', 'kids'), ('four', 'men'), ('table', KNIT)],
                   people=[[M_('#c98a2b', '#33343c'), M_('#3f6f74', d=True)]], base='#e8e4dc', stripe='#3a3b40', desk=('#3a3b40', '#d9a23f')),
}


def build():
    R = Room('room_anchors', cells(), 1024, 1.4, .62)
    for uid, k in CHAINS.items():
        R.node(f'unit_{uid}_dress', layout(uid, **k), dict(unit=uid))
    R.node('unit_SF-027_dress', home_centre(), dict(unit='SF-027'))
    R.node('unit_TF-007_dress', hamleys(), dict(unit='TF-007'))
    return R


def _fill(uid, e=900):
    u = UNIT[uid]
    xs, ys = [p[0] for p in u['polygon']], [p[1] for p in u['polygon']]
    return (sum((min(xs), max(xs))) / 2, sum((min(ys), max(ys))) / 2, FLOOR[u['level']] + 2.9, (max(xs) - min(xs)) * .9, (max(ys) - min(ys)) * .9, e)


Z0, Z1, Z2, Z3 = FLOOR['UG'], FLOOR['FF'], FLOOR['SF'], FLOOR['TF']
S_ = dict(size=(900, 600), samples=36, exposure=.5)
VIEWS = {
    'lifestyle': dict(eye=(-9.2, -21.6, Z0 + 1.6), yaw=180, lens=20, levels=('UG',), lamps=[_fill('UG-001', 2200), (-10, -20, Z0 + 2.9, 4, 14, 150)], photo='interior/int17_lifestyle_storefront.webp', **S_),
    'max': dict(eye=(-11.6, 27.2, Z1 + 1.6), yaw=62, lens=20, levels=('FF',), lamps=[_fill('FF-011', 2600), (-8, 28, Z1 + 2.9, 14, 3, 150)], photo='interior/int19_max_storefront_bulkhead.jpg', **S_),
    'homecentre': dict(eye=(14.2, -20.8, Z2 + 1.7), at=(28, -23.4, Z2 + .9), lens=20, levels=('SF',), lamps=[_fill('SF-027', 2600)], **S_),
    'hamleys': dict(eye=(-8.6, -26.2, Z3 + 1.7), at=(3, -29.6, Z3 + 1.0), lens=18, levels=('TF',), lamps=[_fill('TF-007', 1800)], **S_),
    'hm': dict(eye=(13.6, -25.4, Z0 + 1.7), at=(28, -24, Z0 + 1.2), lens=20, levels=('UG',), lamps=[_fill('UG-028', 2600)], **S_),
}
