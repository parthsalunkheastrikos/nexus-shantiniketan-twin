"""Tenant units: shell, fit-out and frontage styles.
Every unit gets its own look: colours follow the real shop's general scheme (no logos, names are drawn by the app)."""
import math
import random
import zlib
import numpy as np
from .mb import MB, ccw, tess, area2
from . import kit_interior as I, displays as D

PI = math.pi
P = 'paint'

# name keyword -> (front variant, front colour or None, back wall, side walls, floor, ceiling, cove light)
STYLE = {
    # lower ground
    'spar': ('open', '#c4161c', '#1d6b3a', '#eef0ea', '#d6d3cb', '#e9e9e6', 'light_cool'),
    'decathlon': ('open', '#1f5fae', '#dfe6ee', '#f1f3f5', '#c9cccf', '#f4f4f2', 'light_cool'),
    'reliance': ('open', '#1b1d22', '#1d3f7a', '#e9edf2', '#c9c9c8', '#2a2b2e', 'light_blue'),
    'lenskart': ('glass', '#e9e6df', '#cfa24a', '#f1ece2', '#c9b89d', '#f4f1ea', 'light_warm'),
    'salt': ('timber', '#d1be42', '#6b4a33', '#8a6a4e', '#6b4a33', '#24211f', 'light_warm'),
    'over donuts': ('open', '#101113', '#d9487f', '#efe9e0', '#b9b3a8', '#24211f', 'light_warm'),
    'vaya': ('open', '#f1f1ee', '#f4f4f2', '#f4f4f2', '#d9d6d0', '#f4f4f2', 'light_green'),
    'miniso': ('open', '#b3202a', '#efe9e0', '#f4f2ee', '#d9cbb3', '#f4f3ef', 'light_cool'),
    # upper ground
    'h&m': ('glass', '#f1f1ef', '#f4f4f2', '#f6f6f4', '#d9d6d0', '#f4f4f2', 'light_warm'),
    'westside': ('glass', '#101113', '#d9d2c4', '#e9e3d8', '#c9b89d', '#f1f0ec', 'light_green'),
    'lifestyle': ('open', '#26282c', '#8a5f45', '#ece8e0', '#d2ccc1', '#f4f3ef', 'light_cool'),
    'tanishq': ('glass', '#3a2620', '#7b2630', '#efe2cc', '#d9c7a8', '#f4ead8', 'light_gold'),
    'orra': ('glass', '#101113', '#3a3f46', '#e6e1d6', '#cfccc6', '#f4f1ea', 'light_cool'),
    'giva': ('open', '#dfe0e2', '#e9a9bf', '#f6eef0', '#d9d6d0', '#f8f5f4', 'light_cool'),
    'mac': ('open', '#0f1012', '#1b1c1f', '#26282b', '#3a3b3f', '#1c1d20', 'light_cool'),
    'zimson': ('glass', '#131417', '#5a4632', '#e6dccb', '#b9a58a', '#f1ece2', 'light_warm'),
    'punjab': ('heritage', '#3a2618', '#6b3f22', '#8a5f3a', '#5a3b28', '#1f1a17', 'light_gold'),
    'toscano': ('timber', '#1f5a5a', '#2f7a72', '#d9cbb0', '#8a6243', '#24211f', 'light_warm'),
    'starbucks': ('timber', '#1c3b30', '#1c4a3a', '#7a5a41', '#8a6a4e', '#24211f', 'light_warm'),
    'body': ('timber', '#1f4a35', '#1f4a35', '#efe7d6', '#b08d66', '#f4f1ea', 'light_warm'),
    'nykaa': ('open', '#d43d77', '#e05a8f', '#fbeef3', '#e6d9d6', '#f8f5f4', 'light_cool'),
    'croma': ('portal', '#0f1112', '#1a8f86', '#3a3d40', '#6d6e70', '#1c1d20', 'light_cool'),
    # first floor
    'max': ('open', '#cdb594', '#e6e2da', '#f1f0ec', '#d9d6d0', '#f1f0ec', 'light_blue'),
    'zudio': ('glass', '#1b1c1f', '#e3e0da', '#f1f0ec', '#bdb9b1', '#f1f0ec', 'light_cool'),
    'superdry': ('timber', '#2f5a3a', '#7a1f1c', '#3a2e28', '#6b4a33', '#1f1d1c', 'light_red'),
    'puma': ('portal', '#101113', '#b0121f', '#26282b', '#8d8b88', '#1c1d20', 'light_red'),
    'blackberrys': ('glass', '#121316', '#4a4f58', '#d9d4ca', '#8a6a4e', '#f1f0ec', 'light_warm'),
    'jack': ('open', '#141619', '#2b3a4b', '#8a7a6a', '#8a6a4e', '#1f2023', 'light_warm'),
    'nautica': ('timber', '#5a4030', '#22375a', '#e9e3d8', '#a5835e', '#f1f0ec', 'light_warm'),
    'tommy': ('glass', '#121316', '#1c2b45', '#f1f0ec', '#c9b89d', '#f1f0ec', 'light_warm'),
    'crocs': ('open', '#6fae2e', '#6fae2e', '#e9ece2', '#cfc8ba', '#f1f0ec', 'light_cool'),
    'skechers': ('glass', '#1b1d22', '#1f57a5', '#eef0f2', '#cfccc6', '#f1f0ec', 'light_cool'),
    'levi': ('portal', '#a8232b', '#efe9dd', '#d9cbb5', '#a5835e', '#f1f0ec', 'light_warm'),
    'polo': ('heritage', '#1c2b45', '#1c2b45', '#eadfcb', '#8a6243', '#f1f0ec', 'light_warm'),
    # second floor
    'home centre': ('open', '#eceae4', '#cfc0a5', '#f4f1ea', '#d9cbb3', '#f8f8f6', 'light_cool'),
    'trends': ('open', '#e9e7e2', '#c9ccd0', '#f1f0ec', '#cfccc6', '#f4f3ef', 'light_cool'),
    'style union': ('open', '#141518', '#b9a58a', '#ece8e0', '#cfc8ba', '#f1f0ec', 'light_cool'),
    'mothercare': ('open', '#eef1f2', '#7fb2cf', '#f4f6f7', '#d9cbb3', '#f8f8f6', 'light_cool'),
    'chumbak': ('glass', '#1f2a30', '#e0a02c', '#f1e6d2', '#b08d66', '#f4f1ea', 'light_warm'),
    'biba': ('heritage', '#7a141c', '#a5463a', '#efe0cc', '#c7a57c', '#f4ead8', 'light_warm'),
    'indya': ('glass', '#3a2a1c', '#d9a53a', '#f4e6c8', '#c7a57c', '#f4ead8', 'light_gold'),
    'kushal': ('open', '#5a1420', '#8a2b38', '#f1e2c8', '#c7a57c', '#f4ead8', 'light_warm'),
    'soch': ('portal', '#2a1a18', '#a03524', '#e7cfae', '#b98d5f', '#f4ead8', 'light_warm'),
    'aurelia': ('open', '#d98a2b', '#2fa5a0', '#f4ead8', '#c7a57c', '#f4ead8', 'light_gold'),
    'manyavar': ('portal', '#a3161c', '#c98a3a', '#efe0c4', '#b98d5f', '#f4ead8', 'light_warm'),
    'mochi': ('portal', '#101113', '#8a2b2b', '#efe9e0', '#b9a58a', '#f1f0ec', 'light_warm'),
    'barbeque': ('heritage', '#4a5a68', '#3a4652', '#c9b89d', '#6b4a33', '#1f1d1c', 'light_gold'),
    'fox': ('frames', '#131415', '#5a3b28', '#3c3a38', '#6b4a33', '#17181a', 'light_warm'),
    # third and fourth floor
    'hamleys': ('heritage', '#9e1b20', '#b3202a', '#e9ddcf', '#4f8f4a', '#f1f0ec', 'light_warm'),
    'mcdonald': ('open', '#26282b', '#e0a520', '#b3322a', '#b9b3a8', '#24211f', 'light_warm'),
    'wow': ('open', '#e0701f', '#e0701f', '#efe0c4', '#b9b3a8', '#24211f', 'light_warm'),
    'deccan': ('open', '#141416', '#c9a03a', '#3a3632', '#b9b3a8', '#24211f', 'light_warm'),
    'asia seven': ('open', '#101113', '#b3202a', '#2a2b2e', '#b9b3a8', '#24211f', 'light_warm'),
    'street food': ('open', '#141416', '#c02a78', '#3a2f36', '#b9b3a8', '#24211f', 'light_warm'),
    'taco bell': ('open', '#4b2a78', '#6a3fa0', '#e2d7ec', '#b9b3a8', '#24211f', 'light_warm'),
    'kfc': ('open', '#101113', '#a3161c', '#efe9e0', '#b9b3a8', '#24211f', 'light_warm'),
    'burger king': ('open', '#101113', '#c9641f', '#e9d9bf', '#b9a78c', '#24211f', 'light_warm'),
    'domino': ('open', '#101113', '#1c4f86', '#e9eef2', '#b9b3a8', '#24211f', 'light_cool'),
    'timezone': ('timber', '#3a2a1c', '#2a1748', '#1d1a2b', '#26222f', '#15141a', 'light_gold'),
    'play': ('open', '#e8a51c', '#2f9fb5', '#f2d36a', '#e4c79a', '#f4f3ef', 'light_warm'),
    'crossword': ('timber', '#c9962c', '#7a2620', '#e9dcc4', '#9c7348', '#f1ece1', 'light_warm'),
    'pixels': ('open', None, '#3a3b41', '#d9d6d0', '#7a5e4a', '#1d1f22', 'light_warm'),
    'cinepolis': ('portal', '#0e0e0f', '#1a1a1d', '#232327', '#cbbfae', '#121214', 'light_gold'),
}
GENERIC = {
    'fashion': [('portal', None, '#8a4b3c'), ('open', None, '#c9b79c'), ('timber', None, '#6b4a33'), ('glass', None, '#8f98a3'),
                ('portal', '#e6e2da', '#33506b'), ('open', '#2a2b2e', '#a8a29a')],
    'beauty': [('open', '#efe3e0', '#d9a3a0'), ('heritage', '#33403a', '#5a7a63'), ('open', '#f1eee8', '#c9a9c0'), ('timber', '#3f5a3a', '#7f9b5a')],
    'jewellery': [('heritage', '#2b2430', '#5c4a66'), ('portal', '#efe9dd', '#9c7a4a'), ('heritage', '#1f3d38', '#2f5b52'), ('glass', None, '#3a4a66')],
    'electronics': [('glass', None, '#d9dcdf'), ('portal', None, '#2f3a48'), ('glass', '#1b1c1f', '#4a5560')],
    'food': [('timber', None, '#a5532e'), ('open', '#2a2725', '#c98a3a'), ('timber', '#3a2a22', '#5b7a4a'), ('portal', '#7b2b22', '#d9a35a')],
    'home': [('timber', None, '#8a9a86'), ('open', None, '#c2a98a')],
    'services': [('glass', None, '#6f8fa3'), ('open', '#dfe3e5', '#8aa0a8')],
    'kids': [('open', '#e0b22a', '#4f9fb5'), ('open', '#4f9fb5', '#e08a5a')],
    'anchor': [('open', None, '#c9b79c')],
    'entertainment': [('portal', None, '#3a2f55')],
}
CLOSED = ('vacant', 'termination', 'handover')
# interior schemes per trade: accent (back wall), side walls, floor, ceiling, lamp colour, wall fixture, timber/shelf colour
W_, C_, G_ = 'light_shop', 'light_shop_cool', 'light_shop_gold'
SCHEMES = {
    'fashion': [('#8a4b3c', '#ece4d6', '#a5835e', '#f1f0ec', W_, 'open', '#cbb394'), ('#33506b', '#e6e8ea', '#c9c5bd', '#26282b', C_, 'ladder', '#8a6a4e'),
                ('#4a5a48', '#e3dfd2', '#8a6a4e', '#f1ece2', G_, 'slat', '#a47a52'), ('#d9d2c6', '#f4f2ee', '#cfccc6', '#f4f3ef', C_, 'cubby', '#f1eee8'),
                ('#2a2b2f', '#5b5c61', '#6d6e70', '#1c1d20', W_, 'niche', '#3a3b3f'), ('#b98a5a', '#efe6d6', '#6b4a33', '#24211f', G_, 'cubby', '#7d5a3e')],
    'beauty': [('#d9a3a0', '#fbeeec', '#e6d9d6', '#f8f5f4', W_, 'niche', '#e9c9c0'), ('#5a7a63', '#eef0e6', '#b08d66', '#f4f1ea', G_, 'slat', '#a47a52'),
               ('#1f2024', '#3a3b40', '#55565a', '#17181a', C_, 'ladder', '#c9ccce'), ('#c9a9c0', '#f6f0f5', '#d9d6d0', '#f8f5f8', C_, 'cubby', '#ffffff'),
               ('#c98a4a', '#f6e9d6', '#a5835e', '#f4ead8', G_, 'open', '#8a5a36')],
    'jewellery': [('#5c2a3a', '#efe2cc', '#d9c7a8', '#f4ead8', G_, 'niche', '#8a5a36'), ('#1f3d38', '#dfe3d6', '#b9a58a', '#f1ece2', W_, 'cubby', '#c9a24a'),
                  ('#2b3350', '#e6e6ee', '#cfccc6', '#f4f1ea', C_, 'niche', '#d9dbde'), ('#efe6d6', '#faf6ee', '#e4d6bb', '#faf6ee', W_, 'open', '#d9b98a'),
                  ('#e9b9c4', '#fbf0f2', '#d9d6d0', '#fbf6f6', C_, 'slat', '#f1dfe2')],
    'electronics': [('#d9dcdf', '#f1f2f3', '#cfccc6', '#f4f4f4', C_, 'ladder', '#c9a578'), ('#1b1c1f', '#33363b', '#55565a', '#17181a', C_, 'slat', '#2f3236'),
                    ('#1a5f8a', '#e6edf2', '#b9bcbf', '#f1f0ec', W_, 'open', '#e6e7e6'), ('#c9a578', '#efe9df', '#a5835e', '#26282b', G_, 'cubby', '#c9a578')],
    'food': [('#a5532e', '#d9b98a', '#6b4a33', '#24211f', G_, 'slat', '#7d5133'), ('#2f5a4a', '#e3e0d2', '#b9b3a8', '#24211f', W_, 'ladder', '#8a5a36'),
             ('#d9b23a', '#f1ece0', '#8a8d8b', '#f1f0ec', C_, 'open', '#efe9dd'), ('#6b2a26', '#3a2f2b', '#4c3a2e', '#17181a', G_, 'niche', '#5a3b28'),
             ('#e9e6df', '#cfe0dc', '#d9d6d0', '#f4f3ef', C_, 'cubby', '#c9a578')],
    'home': [('#8a9a86', '#efece2', '#a5835e', '#f1f0ec', W_, 'ladder', '#a47a52'), ('#b5654a', '#f1e4d4', '#8a6243', '#f4ead8', G_, 'cubby', '#8a5a36'),
             ('#e0a02c', '#f4ead2', '#c9b89d', '#f4f1ea', W_, 'open', '#f1eee8'), ('#4f6470', '#e4e8ea', '#c9c5bd', '#f4f3ef', C_, 'slat', '#c9b394')],
    'services': [('#6f8fa3', '#eceff1', '#cfccc6', '#f4f4f4', C_, 'niche', '#f1f0ec'), ('#2a2b2e', '#c9c5bd', '#8a6a4e', '#1f2023', G_, 'ladder', '#6b4a33'),
                 ('#cfa24a', '#f4efe2', '#c9b89d', '#f4f1ea', W_, 'open', '#e6d2a8'), ('#7a8a7a', '#eef0ea', '#b9b3a8', '#f1f0ec', W_, 'cubby', '#cbb394')],
    'kids': [('#4f9fb5', '#f4f0e2', '#e4c79a', '#f8f8f6', W_, 'cubby', '#f2c230'), ('#e08a5a', '#fbf2e6', '#d9cbb3', '#f8f8f6', G_, 'open', '#ffffff'),
             ('#7fb2cf', '#f4f6f7', '#d9cbb3', '#f8f8f6', C_, 'niche', '#e9d2a8'), ('#6fae5a', '#f6f6e8', '#cfc8ba', '#f8f8f6', W_, 'ladder', '#c9a578')],
}


def scheme(u):
    """Deterministic interior scheme. A shop whose real front is known keeps its own colours and takes lamp and fixture from it."""
    L = SCHEMES.get(u['category'], SCHEMES['fashion'])
    return L[(seed_of('2976:' + u['id'])) % len(L)]
# furnished by room_*.glb (blender/rooms); here they get shell and front only
ROOM_KEYS = ('spar', 'timezone', 'play', 'crossword', 'fox', 'cinepolis', 'pixels')


def is_room(u):
    n = ' ' + u['name'].lower()
    return u['category'] == 'anchor' or '-KT' in u['id'] or any(' ' + k in n for k in ROOM_KEYS)


def seed_of(uid):
    return zlib.crc32(uid.encode())


def style(u):
    n = ' ' + u['name'].lower()
    if u['id'] == 'LG-014A':                       # Decathlon since Nov 2025 (int75): neutral blue sports front
        return STYLE['decathlon']
    if u['status'] in CLOSED:
        return ('shutter', None, '#cfcdc8', '#d9d8d4', '#b9b7b2', '#e4e3df', 'light_cool')
    for k, v in STYLE.items():
        if ' ' + k in n:
            return v
    r = random.Random(seed_of(u['id']))
    var, tint, acc = r.choice(GENERIC.get(u['category'], GENERIC['fashion']))
    q = scheme(u)
    return (var, tint, *q[:4], {W_: 'light_warm', C_: 'light_cool', G_: 'light_gold'}[q[4]])


# ----------------------------------------------------------- 2D helpers
def inside(p, poly):
    x, y = p
    c = False
    n = len(poly)
    for i in range(n):
        (x0, y0), (x1, y1) = poly[i], poly[(i + 1) % n]
        if (y0 > y) != (y1 > y) and x < (x1 - x0) * (y - y0) / (y1 - y0) + x0:
            c = not c
    return c


def seg_dist(p, a, b):
    vx, vy = b[0] - a[0], b[1] - a[1]
    l2 = vx * vx + vy * vy
    t = 0 if l2 < 1e-9 else max(0, min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / l2))
    return math.hypot(p[0] - a[0] - t * vx, p[1] - a[1] - t * vy)


def edge_dist(p, poly):
    return min(seg_dist(p, poly[i], poly[(i + 1) % len(poly)]) for i in range(len(poly)))


def cut_edge(a, b, segs, tol=.35):
    """Split a->b into (free parts, parts covered by collinear segs)."""
    a, b = np.array(a, float), np.array(b, float)
    l = np.linalg.norm(b - a)
    if l < .05:
        return [], []
    d = (b - a) / l
    iv = []
    for p, q in segs:
        p, q = np.array(p, float) - a, np.array(q, float) - a
        if abs(p[0] * d[1] - p[1] * d[0]) < tol and abs(q[0] * d[1] - q[1] * d[0]) < tol:
            s0, s1 = sorted((p.dot(d), q.dot(d)))
            s0, s1 = max(0, s0), min(l, s1)
            if s1 - s0 > .4:
                iv.append((s0, s1))
    iv.sort()
    free, cov, s = [], [], 0.0
    for s0, s1 in iv:
        if s0 - s > .05:
            free.append((s, s0))
        if s1 > s:
            cov.append((max(s, s0), s1))
        s = max(s, s1)
    if l - s > .05:
        free.append((s, l))
    f = lambda t: tuple(a + d * t)
    return [(f(p), f(q)) for p, q in free], [(f(p), f(q)) for p, q in cov]


def grid_points(poly, dx, dy, clear, limit, avoid=()):
    xs, ys = [p[0] for p in poly], [p[1] for p in poly]
    w, h = max(xs) - min(xs), max(ys) - min(ys)
    while w / dx * h / dy > limit * 1.6:
        dx *= 1.12
        dy *= 1.12
    nx, ny = max(1, int(w / dx)), max(1, int(h / dy))
    out = []
    for i in range(nx):
        for j in range(ny):
            p = (min(xs) + (i + .5) * w / nx, min(ys) + (j + .5) * h / ny)
            if inside(p, poly) and edge_dist(p, poly) > clear and not any(abs(p[0] - c[0]) < 1.1 and abs(p[1] - c[1]) < 1.1 for c in avoid):
                out.append((p, i, j))
    return out[:limit]


# ----------------------------------------------------------- fit-out pieces
_C = {}


def piece(key, fn):
    if key not in _C:
        _C[key] = fn()
    return _C[key]


def screen_wall(w=3.2, r=None):
    m = MB('tvs')
    m.box(0, -.04, 0, w, .08, 2.5, P, color='#1b1c1f', skip='BN')
    for i in range(2):
        for j in range(2):
            m.box(-w / 4 + i * w / 2, -.10, .45 + j * 1.0, w * .44, .05, .82, P, color=r.choice(('#2f6fb0', '#c2563a', '#3f9a7a', '#7a4fb0', '#d9a23a')), skip='N')
    return m


def glass_counter(w=1.8):
    m = MB('gcounter')
    m.box(0, 0, 0, w, .6, .72, P, color='#efe9dd', skip='B')
    m.box(0, 0, .72, w * .98, .56, .22, P, color='#d9e2e2', skip='B')
    m.box(0, 0, .94, w, .6, .03, P, color='#c79a4b')
    for i in range(4):
        m.box(-w * .36 + i * w * .24, 0, .97, .16, .16, .10, P, color=('#5a1a24', '#efe9dd', '#24262a')[i % 3], skip='B')
    return m


def till_counter(w, accent):
    m = MB('till')
    m.box(0, 0, 0, w, .75, 1.05, P, color=accent, skip='B')
    m.box(0, 0, 1.05, w, .85, .05, P, color='#e9e6df')
    n = max(1, int(w / 1.6))
    for i in range(n):
        m.box(-w / 2 + (i + .5) * w / n, -.1, 1.10, .32, .08, .30, P, color='#17181a', skip='B')
    return m


def menu_wall():
    m = MB('menu')
    m.box(0, -.05, 1.75, 2.4, .1, .75, P, color='#17181a', skip='N')
    for i in range(3):
        m.box(-.78 + i * .78, -.11, 1.82, .70, .02, .60, P, color=('#f2d9a0', '#e9e6df', '#f0b98a')[i], skip='N')
    m.box(0, -.04, .9, 2.4, .08, .5, P, color='#c9ccce', skip='N')
    return m


def demo_table(r):
    m = MB('demo')
    m.box(0, 0, .82, 2.0, .9, .06, P, color='#c9a578')
    for s in (-1, 1):
        m.box(s * .85, 0, 0, .08, .8, .82, P, color='#e6e7e6', skip='BT')
    for i in range(4):
        m.box(-.72 + i * .48, 0, .88, .34, .24, .02, P, color='#2a2b2e', skip='B')
        m.box(-.72 + i * .48, .12, .90, .34, .02, .22, P, color=r.choice(('#4f9fd0', '#d9d9dc', '#8a6fd0')))
    return m


# ----------------------------------------------------------- units
def fit_out(m, u, poly, slots, z, cols):
    """Furniture by trade. slots: wall positions (point, angle, is_back_wall)."""
    cat, name, A = u['category'], u['name'].lower(), abs(area2(poly)) / 2
    r = random.Random(seed_of(u['id']))
    sd = seed_of(u['id'])
    big = A > 700
    rr = lambda n: random.Random(seed_of(cat) + n)
    front = u['frontage']
    slots = [s for s in slots if all(seg_dist(s[0], *f) > 1.2 for f in front) and not any(math.dist(s[0], c) < 1.0 for c in cols)]
    r.shuffle(slots)
    cap = 34 if big else 12
    ahead = lambda c, a, k: (c[0] + k * math.sin(a), c[1] - k * math.cos(a))

    def put(key, fn, c, a=0.0):
        m.stamp(piece(key, fn), c[0], c[1], z, a)
    pts = lambda dx, dy, cl, lim: grid_points(poly, dx, dy, cl, lim, cols)
    if cat == 'food':
        back = style(u)[2]
        for c, a, f in sorted(slots, key=lambda s: not s[2])[:4 if A > 60 else 2]:
            put('menu', menu_wall, c, a)
            put(('till', back), lambda: till_counter(2.4, back), ahead(c, a, 1.35), a)
        if A > 45:
            for c, i, j in pts(2.6, 2.4, 2.0, 70 if big else 22):
                k = (i + j) % 2
                put(('ft', k), lambda: I.food_table(4 if k else 2, '#33302d' if k else '#a5532e', '#a47a52'), c, (j % 2) * PI / 4)
    else:
        kind, q = D.kind_of(u), scheme(u)
        acc, shelf, wood = style(u)[2], q[5], q[6]
        for k, (c, a, f) in enumerate(slots[:cap]):
            v = (sd + k) % 3
            if kind == 'cloth' and k % 3 == 2:
                D.LOG['rack'] += 1
                put(('wr', acc, wood, v), lambda: D.wall_rail(v, acc, wood), c, a)
            else:
                put(('wu', kind, shelf, acc, wood, v), lambda: D.wall_unit(kind, shelf, v, acc, wood), c, a)
        for c, i, j in pts(*((3.0, 2.6) if kind in ('jewel', 'beauty', 'eyewear', 'tech') else (2.7, 2.4)), 1.5, 60 if big else 14):
            v = (i * 7 + j * 3 + sd) % 6
            if kind == 'cloth' and v % 3:
                D.LOG['rack'] += 1
            put(('fp', kind, acc, wood, v), lambda: D.floor_piece(kind, v, acc, wood), c, (v % 2) * PI / 2)
        if slots:
            put('cnt', I.counter, ahead(slots[0][0], slots[0][1], 1.5), slots[0][1])


def unit_shell(u, z, h, stat, cols=(), inner=()):
    """MB for unit_<id>_shell in site coordinates (floor, ceiling, wall lining, furniture: one material).
    inner: units lying inside this one, which are kept free of furniture. Light panels go to stat."""
    var, tint, back, side, flr, ceil, _ = style(u)
    m = MB()
    poly = ccw(u['polygon'])
    front = u['frontage']
    pts, tri = tess([poly])
    m.add([(p[0], p[1], z + .012) for p in pts], tri, P, color=flr)
    m.add([(p[0], p[1], z + h) for p in pts], [t[::-1] for t in tri], P, color=ceil)
    fc = np.mean([p for s in front for p in s], axis=0) if front else np.array(poly[0], float)
    edges = []
    for i in range(len(poly)):
        edges += cut_edge(poly[i], poly[(i + 1) % len(poly)], front)[0]
    score = lambda e: np.linalg.norm(np.mean(e, axis=0) - fc) * (1 if math.dist(*e) > 2 else .2)
    far = max(range(len(edges)), key=lambda i: score(edges[i])) if edges else -1
    slots = []
    for i, (a, b) in enumerate(edges):
        a, b = np.array(a), np.array(b)
        l = np.linalg.norm(b - a)
        d = (b - a) / l
        nr = np.array([-d[1], d[0]])               # into the shop
        p, q = a + nr * .07, b + nr * .07
        m.quad((*q, z), (*p, z), (*p, z + h), (*q, z + h), P, color=back if i == far else side)
        k = int((l - .5) / 2.5)
        for j in range(k):
            c = a + d * (l * (j + .5) / k) + nr * .10
            slots.append(((float(c[0]), float(c[1])), math.atan2(-d[1], -d[0]), i == far))
    if u['status'] in CLOSED and u['id'] != 'LG-014A':
        return m
    avoid = list(cols)
    for o in inner:
        xs, ys = [p[0] for p in o['polygon']], [p[1] for p in o['polygon']]
        x = min(xs)
        while x <= max(xs) + .1:
            y = min(ys)
            while y <= max(ys) + .1:
                avoid.append((x, y))
                y += 1.5
            x += 1.5
    if not is_room(u):
        fit_out(m, u, poly, slots, z + .012, avoid)
    for c, i, j in grid_points(poly, 3.4, 3.0, .9, 60 if abs(area2(poly)) > 1400 else 14):
        stat.box(c[0], c[1], z + h - .035, 1.15, .22, .03, scheme(u)[4], skip='TNSEW')
    return m


def north_front(uid, m, g, a, w, z, h):
    """The two shops everybody sees from the bridge, after int05 and int01. Local x from the west end, passage towards -y.
    MAX: blue line under the ceiling, blue-washed slats, white windows with figures and big red posters.
    Westside: black gloss wall with a green line, warm open bays with clothes rails. Names are drawn by the app."""
    t, l = MB(), MB()
    op = h - .34
    B = lambda x0, x1, z0, z1, y0, y1, c, sk='': t.box((x0 + x1) / 2, (y0 + y1) / 2, z0, x1 - x0, y1 - y0, z1 - z0, P, color=c, skip=sk)
    r = random.Random(12)

    def rails(x0, x1, y, cols):
        for zz, L in ((1.95, .82), (1.02, .78)):
            B(x0, x1, zz, zz + .03, y - .015, y + .015, '#24262a')
            n = int((x1 - x0) / .11)
            for i in range(n):
                t.box(x0 + (i + .5) * (x1 - x0) / n, y, zz - L * r.uniform(.82, 1), .06, .42, L * .9, P, color=cols[(i // 5) % len(cols)], skip='T')

    def poster(x0, x1, z0, z1, y=-.06):
        """Red offer poster hung in the window: white bars, no words."""
        B(x0, x1, z0, z1, y - .015, y + .015, '#d8362b')
        cx, ww, hh = (x0 + x1) / 2, x1 - x0, z1 - z0
        for f0, f1, k in ((.74, .84, .62), (.30, .62, .70), (.14, .19, .40)):
            t.box(cx, y - .02, z0 + hh * f0, ww * k, .01, hh * (f1 - f0), P, color='#f6f3ee', skip='N')
    if uid == 'FF-011':
        e = w
        B(0, e, op, h, -.06, .22, '#e9ebee', 'N')
        l.box(e / 2, -.09, op - .02, e, .05, .06, 'light_blue', skip='N')
        l.box(e - .04, -.09, op - .62, .05, .05, .62, 'light_blue', skip='N')
        s1 = min(3.4, e * .26)                              # slatted wall washed blue at the west end
        B(0, s1, 0, op, .02, .10, '#39345c', 'BN')
        for i in range(int(s1 / .16)):
            B(i * .16 + .03, i * .16 + .10, 0, op, -.05, .02, '#6a62a8', 'BN')
        x = s1
        n = max(2, round((e - s1) / 3.1))
        ww = (e - s1) / n
        for i in range(n):                                  # white window bays
            x0, x1 = x + i * ww, x + (i + 1) * ww
            B(x0 - .06, x0 + .06, 0, op, -.05, .06, '#dcdcd9', 'BT')
            l.quad((x0, 0, .05), (x1, 0, .05), (x1, 0, op), (x0, 0, op), 'glass_shop')
            B(x0, x1, 0, .12, .05, 1.5, '#efeeea', 'BN')
            B(x0, x1, 0, op, 1.55, 1.6, '#f1ece2', 'BN')
            l.box((x0 + x1) / 2, .8, op - .04, ww * .7, .10, .03, 'light_shop', skip='T')
            rails(x0 + .3, x0 + ww * .52, 1.3, ('#e4b9a0', '#c9a3a0', '#d9cdbb', '#a8352c', '#8f9fb0'))
            B(x0 + ww * .60, x0 + ww * .92, .7, 2.35, 1.5, 1.54, ('#8fb3d0', '#d9c4b0', '#a9c4b0')[i % 3], 'N')        # photo panel, abstract
            t.ellipsoid(x0 + ww * .76, 1.48, 1.75, .17, .02, .22, P, n=10, m=6, color='#c99a78')
            t.ellipsoid(x0 + ww * .76, 1.47, 1.22, .30, .02, .34, P, n=10, m=6, color=('#e9e6df', '#33506b', '#b23a35')[i % 3])
            for q, c in ((.30, '#c23a34'), (.56, '#e9a83a' if i % 2 else '#d8d4cc')):
                D.LOG['mannequin'] += 1
                I.mannequin(t, x0 + ww * q, .62, .12, c, r.uniform(-.4, .4))
            if i == 0:
                poster(x0 + ww * .78, x0 + ww * .98, 1.75, 2.55)
            elif i == n - 1:
                poster(x0 + ww * .28, x0 + ww * .84, .95, 2.35)
        B(e - .06, e, 0, op, -.05, .2, '#dcdcd9', 'BT')
        sg = dict(x=e - 1.35, z=op - .36, w=1.5, size=.46)
    else:
        bw = min(4.9, w * .42)
        x0 = .15
        t.box(x0 + bw / 2, .06, 0, bw, .24, op, P, color='#0c0e0d', skip='BN')
        l.box(x0 + bw / 2, -.09, 1.12, bw, .04, .11, 'light_green', skip='N')
        l.box(x0 + bw / 2, -.075, op - .03, bw, .03, .03, 'light_shop', skip='N')
        B(0, x0, 0, op, -.06, .2, '#8b9294', 'BT')
        B(0, w, op, h, -.05, .22, '#17181a', 'N')
        n = max(2, round((w - x0 - bw) / 2.8))
        ww = (w - x0 - bw) / n
        for i in range(n):
            p0 = x0 + bw + i * ww
            B(p0, p0 + .16, 0, op, -.05, .3, '#9aa0a2' if i == 0 else '#c9bfae', 'BT')
            B(p0 + .16, p0 + ww, 0, op, 1.9, 1.95, '#d9b98a', 'BN')
            B(p0 + .16, p0 + ww, 0, .015, 0, 1.9, '#cdb594', 'B')
            l.box(p0 + ww / 2 + .08, 1.0, op - .05, ww * .6, .12, .03, 'light_shop_gold', skip='T')
            rails(p0 + .35, p0 + ww - .2, 1.62, ('#e9dcc4', '#2a2b2e', '#b08d66', '#8a4b3c', '#d9d4ca', '#5e6a54'))
            if i % 2:
                D.LOG['mannequin'] += 1
                I.mannequin(t, p0 + ww * .5, .8, .015, '#2a2b2e', .2)
        l.box(x0 + bw + (w - x0 - bw) / 2, -.09, 1.12, 0.01, .01, .01, 'light_green', skip='N')
        sg = dict(x=x0 + bw / 2 + .1, z=1.92, w=3.9, size=1.15)
    m.stamp(t, a[0], a[1], z)
    g.stamp(l, a[0], a[1], z)
    return dict(at=[round(float(a[0] + sg['x']), 3), round(float(a[1] - .12), 3)], h=round(z + sg['z'], 3), w=sg['w'], size=sg['size'], heading=0.0, main=True)


def fronts(u, z, h, stat):
    """Shopfront MB for unit_<id>_front plus sign anchors. A long frontage is divided into bays of up to 9 m;
    the clean fascia for the tenant name is the main anchor (w x size, metres)."""
    var, tint, *_, cove = style(u)
    poly = ccw(u['polygon'])
    m, signs = MB(), []
    kind = D.kind_of(u)
    for k, (a, b) in enumerate(sorted(u['frontage'], key=lambda s: -math.dist(*s))):
        a, b = np.array(a, float), np.array(b, float)
        l = np.linalg.norm(b - a)
        if l < .9:
            continue
        d = (b - a) / l
        mid = (a + b) / 2 + np.array([-d[1], d[0]]) * .3
        if not inside(tuple(mid), poly):
            a, b, d = b, a, -d
        if u['id'] in ('FF-011', 'FF-112') and abs(d[1]) < .02 and d[0] > 0 and l > 6:
            signs.append(north_front(u['id'], m, stat, a, l, z, h))
            continue
        n = max(1, math.ceil(l / 9.0))
        w = l / n
        rz = math.atan2(d[1], d[0])
        out = np.array([d[1], -d[0]])
        for i in range(n):
            s, g, sg = I.shopfront(w, h, var, seed_of(u['id']) % 9973 + i + 10 * k, tint=tint, display=kind)
            o = a + d * w * i
            m.stamp(s, o[0], o[1], z, rz)
            stat.stamp(g, o[0], o[1], z, rz)
            if var != 'shutter':                    # coloured cove line under the ceiling (int05, int07, int19)
                c = o + d * w / 2 + out * .20
                stat.box(c[0], c[1], z + h - .06, w - .1, .03, .035, cove, rz=rz, skip='N')
            if i == n // 2:
                q = o + d * sg['x'] + out * .20
                signs.append(dict(at=[round(float(q[0]), 3), round(float(q[1]), 3)], h=round(z + sg['z'], 3), w=round(sg['w'], 2),
                                  size=round(sg['h'], 2), heading=round(math.degrees(rz) % 360, 2), main=k == 0))
    return m, signs
