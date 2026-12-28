"""Painted atlas cells and small textures (numpy only). Invented content: no brand, no readable words.

Each cell function returns (rgb h x w x 3 in sRGB 0..1, glow h x w or 0). Row 0 is the top of the picture."""
import math
import numpy as np


def hexc(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def grid(w, h):
    return np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h)      # x right, y down


def canvas(w, h, c):
    return np.ones((h, w, 3)) * hexc(c)


def rect(im, x0, y0, x1, y1, c, glow=None, g=1.0):
    """Fractions of the cell."""
    h, w = im.shape[:2]
    a, b, d, e = int(round(x0 * w)), int(round(x1 * w)), int(round(y0 * h)), int(round(y1 * h))
    im[d:max(e, d + 1), a:max(b, a + 1)] = hexc(c) if isinstance(c, str) else c
    if glow is not None:
        glow[d:max(e, d + 1), a:max(b, a + 1)] = g


def disc(im, cx, cy, r, c, glow=None, g=1.0):
    """r as a fraction of the cell height."""
    h, w = im.shape[:2]
    y, x = np.mgrid[0:h, 0:w]
    m = np.hypot(x + .5 - cx * w, y + .5 - cy * h) < r * h
    im[m] = hexc(c) if isinstance(c, str) else c
    if glow is not None:
        glow[m] = g


def noise(w, h, seed, beta=1.0, ax=1.0, ay=1.0):
    r = np.random.default_rng(seed)
    f = np.fft.rfft2(r.standard_normal((h, w)))
    k = np.hypot(np.fft.rfftfreq(w)[None] * w * ax, np.fft.fftfreq(h)[:, None] * h * ay)
    k[0, 0] = 1
    f = f * k ** -beta
    f[0, 0] = 0
    x = np.fft.irfft2(f, s=(h, w))
    return np.clip(x / x.std() * .2 + .5, 0, 1)


# ------------------------------------------------------------------ surfaces
def flat(w, h, c, g=0):
    return canvas(w, h, c), np.full((h, w), float(g))


def wood(w, h, c='#c9a57c', seed=1, boards=1):
    n = noise(w, h, seed, .8, ax=1, ay=.12) if h > w else noise(w, h, seed, .8, ax=1.0, ay=.10).copy()
    x, y = grid(w, h)
    im = hexc(c) * (.72 + .56 * n)[..., None]
    if boards > 1:
        e = (y * boards) % 1
        im = im * np.where(np.minimum(e, 1 - e) < .04, .55, 1)[..., None]
        t = np.random.default_rng(seed).uniform(.86, 1.12, boards)[(y * boards).astype(int) % boards]
        im = im * t[..., None]
    return im, 0


def brick(w, h, c='#a5664a', mortar='#8d8075', rows=8, cols=5, seed=2):
    x, y = grid(w, h)
    r = (y * rows).astype(int)
    u = x * cols + .5 * (r % 2)
    e = np.minimum(np.minimum(u % 1, 1 - u % 1) * (rows / cols) * (w / h), np.minimum((y * rows) % 1, 1 - (y * rows) % 1))
    t = np.random.default_rng(seed).uniform(.72, 1.2, (rows, cols + 1))[r, u.astype(int) % cols]
    im = hexc(c) * (t * (.85 + .3 * noise(w, h, seed)))[..., None]
    return np.where((e < .07)[..., None], hexc(mortar), im), 0


def tiles(w, h, c='#e6e3dc', grout='#a8a59e', rows=8, cols=4, seed=3, stagger=True):
    x, y = grid(w, h)
    r = (y * rows).astype(int)
    u = x * cols + (.5 * (r % 2) if stagger else 0)
    e = np.minimum(np.minimum(u % 1, 1 - u % 1) * (rows / cols) * (w / h), np.minimum((y * rows) % 1, 1 - (y * rows) % 1))
    t = np.random.default_rng(seed).uniform(.93, 1.04, (rows, cols + 1))[r, u.astype(int) % cols]
    return np.where((e < .06)[..., None], hexc(grout), hexc(c) * t[..., None]), 0


def cubes(w, h, a='#e9e9e7', b='#17181a', n=6):
    """Outlined tumbling-block pattern (the light patterned fascia of int24)."""
    x, y = grid(w, h)
    x = x * w / h * n
    y = y * n
    im = np.ones((h, w, 3)) * hexc(b)
    for s in (0, 1, -1):
        v = (x * s * .5 + y) if s else x
        im[np.abs(((v + (0 if s else 0)) % 1) - .5) > .455] = hexc(a)
    return im, np.full((h, w), .25)


def fascia(w, h, c, c2=None, pattern='plain', g=.55, seed=1):
    """Lit counter sign panel with an empty centre: the app draws the name there."""
    x, y = grid(w, h)
    a, b = hexc(c), hexc(c2 or c)
    im = a + (b - a) * y[..., None]
    if pattern == 'petals':
        r = np.random.default_rng(seed)
        for _ in range(7):
            cx, cy, s = r.choice((r.uniform(0, .2), r.uniform(.8, 1))), r.random(), r.uniform(.10, .22)
            d = np.hypot((x - cx) * w / h, y - cy) / s
            th = np.arctan2(y - cy, (x - cx) * w / h)
            m = d < (.5 + .5 * np.abs(np.cos(2.5 * th + cx * 9)))
            im[m] = im[m] * .55 + hexc('#d9622f') * .45
    elif pattern == 'sun':
        im = im * (1.12 - .5 * np.hypot((x - .5) * 1.2, y - .4))[..., None]
    elif pattern == 'slate':
        im = im * (.8 + .4 * noise(w, h, seed, .7))[..., None]
    elif pattern == 'stripe':
        im = np.where((((x * w / h + y) * 5) % 1 < .5)[..., None], a, b)
        im[(y > .22) & (y < .80)] = a
    elif pattern == 'dots':
        u, v = (x * w / h * 9) % 1 - .5, (y * 9) % 1 - .5
        m = (np.hypot(u, v) < .16) & ((x < .16) | (x > .84))
        im[m] = b
    e = np.minimum(np.minimum(x * w / h, (1 - x) * w / h), np.minimum(y, 1 - y))
    im = np.where((e < .03)[..., None], im * .4, im)
    return np.clip(im, 0, 1), np.where(e < .03, 0, g)


def menu(w, h, bg='#16171a', accent='#f0a63a', seed=1, cols=4, g=.9):
    """Row of menu screens: food pictures, headline bars and price lines."""
    im = canvas(w, h, '#0b0b0c')
    gl = np.zeros((h, w))
    r = np.random.default_rng(seed)
    food = ('#c4592b', '#d99a3f', '#7f9b3f', '#a8432f', '#e2c27a', '#8b4a2a')
    for i in range(cols):
        x0, x1 = (i + .035) / cols, (i + .965) / cols
        b = bg if r.random() < .6 else ('#efe9dc' if bg != '#efe9dc' else accent)
        ink = '#f3efe6' if b != '#efe9dc' else '#2a2523'
        rect(im, x0, .06, x1, .94, b, gl, g)
        k = x1 - x0
        rect(im, x0 + k * .08, .12, x0 + k * .70, .19, accent, gl, g)
        for j in range(2):
            cx, cy = x0 + k * (.27 + .46 * j), .40
            disc(im, cx, cy, .145, '#f3efe6', gl, g)
            disc(im, cx, cy, .115, food[r.integers(6)], gl, g)
            disc(im, cx + .01, cy - .03, .05, food[r.integers(6)], gl, g)
        for j in range(4):
            y = .62 + j * .075
            rect(im, x0 + k * .08, y, x0 + k * r.uniform(.45, .65), y + .028, ink, gl, g * .8)
            rect(im, x0 + k * .80, y, x0 + k * .92, y + .028, accent, gl, g * .8)
    return im, gl


def fridge(w, h, seed=1, g=.8, rows=5, doors=1, frame='#1b1c1f'):
    """Lit glass-door chiller full of bottles and cartons."""
    im = canvas(w, h, '#e8eef2')
    gl = np.full((h, w), g)
    r = np.random.default_rng(seed)
    cols = ('#c8352b', '#2f6fb0', '#e0a92c', '#3f8f4a', '#f1efe8', '#d9702b', '#7a3f8f', '#1f2a44')
    for j in range(rows):
        y1 = .06 + (j + 1) * .90 / rows
        x = .01
        while x < .98:
            c = cols[r.integers(8)]
            n, bw, bh = r.integers(2, 6), r.uniform(.035, .055) / doors * 1.3, r.uniform(.55, .82) * .90 / rows
            for _ in range(n):
                if x + bw > .99:
                    break
                rect(im, x, y1 - bh, x + bw * .86, y1 - .012, hexc(c) * r.uniform(.85, 1.05))
                rect(im, x + bw * .25, y1 - bh - .02, x + bw * .6, y1 - bh, '#f3f3f0')
                x += bw
            x += .006
        rect(im, 0, y1 - .012, 1, y1, '#aab2b8')
    for d in range(doors + 1):
        x = d / doors
        rect(im, max(0, x - .02 / doors - .004), 0, min(1, x + .02 / doors + .004), 1, frame, gl, 0)
    rect(im, 0, 0, 1, .045, frame, gl, 0)
    rect(im, 0, .955, 1, 1, frame, gl, 0)
    return im, gl


def shelf(w, h, kind='grocery', rows=4, seed=1, back='#cfd2d3', board='#eceeed', g=0.0):
    """Face of a stocked shelf unit; rows of facings with real grouping (same pack repeated)."""
    im = canvas(w, h, back)
    r = np.random.default_rng(seed)
    pal = dict(grocery=('#c8352b', '#e6b325', '#2f6fb0', '#3f8f4a', '#f0ece2', '#d9702b', '#6f4a8f', '#8a5a32', '#e58fa0', '#1f3a5a'),
               home=('#d9cdb8', '#8a9a86', '#b77a55', '#e9e3d6', '#5d6f7a', '#c9a45a', '#a34e3c', '#f3f0e8'),
               toys=('#e3342f', '#ffcc22', '#2f8fe0', '#43b04a', '#f58ab5', '#8a4fd0', '#ff8a2a', '#f4f1ea'),
               bottles=('#8a4a1c', '#c98a2b', '#2f5a34', '#d9b36a', '#5a2418', '#e8e0c8', '#3a4a5a'),
               books=('#a8322a', '#1f4a6b', '#d9a93a', '#2f6b4a', '#e9e2d2', '#5a3a6b', '#c9622f', '#22262c', '#6f8fa3'),
               beauty=('#e8b7b0', '#f3e9e2', '#c98a8a', '#2b2a2c', '#d9c49a', '#a9c0b0'))[kind]
    for j in range(rows):
        y0, y1 = j / rows, (j + 1) / rows
        rect(im, 0, y0, 1, y0 + .10 / rows, hexc(back) * .62)                  # shadow under the board above
        x = .008
        while x < .985:
            c = hexc(pal[r.integers(len(pal))])
            if kind == 'books':
                n, bw, bh = r.integers(3, 9), r.uniform(.008, .016), r.uniform(.60, .82)
            elif kind == 'bottles':
                n, bw, bh = r.integers(2, 5), .022, r.uniform(.62, .84)
            elif kind == 'toys':
                n, bw, bh = r.integers(1, 4), r.uniform(.05, .12), r.uniform(.45, .82)
            else:
                n, bw, bh = r.integers(2, 6), r.uniform(.022, .055), r.uniform(.42, .82)
            c2 = hexc(pal[r.integers(len(pal))])
            for _ in range(n):
                if x + bw > .992:
                    x = 1
                    break
                t = r.uniform(.88, 1.06)
                yb = y1 - .085 / rows
                yt = yb - bh / rows * (r.uniform(.94, 1) if kind == 'books' else 1)
                rect(im, x, yt, x + bw * .90, yb, c * t)
                if kind == 'bottles':
                    rect(im, x, yt, x + bw * .28, yt + .34 * (yb - yt), back)
                    rect(im, x + bw * .62, yt, x + bw * .92, yt + .34 * (yb - yt), back)
                    rect(im, x, yt + .55 * (yb - yt), x + bw * .9, yt + .8 * (yb - yt), c2)
                elif kind == 'books':
                    rect(im, x, yt + .15 * (yb - yt), x + bw * .9, yt + .24 * (yb - yt), c2)
                else:
                    rect(im, x + bw * .12, yt + .28 * (yb - yt), x + bw * .78, yt + .62 * (yb - yt), c2)
                x += bw
            x += .004
        rect(im, 0, y1 - .085 / rows, 1, y1, board)
        if kind == 'grocery':
            for i in range(12):
                rect(im, (i + .2) / 12, y1 - .070 / rows, (i + .7) / 12, y1 - .018 / rows, '#f3d23c' if r.random() < .3 else '#ffffff')
    return im, np.full((h, w), g)


def clothes(w, h, seed=1, pal=('#a8352c', '#27466b', '#d8d4cc', '#c98a2b', '#5e7a5a', '#7a5a86', '#2b2c30'), group=4, long=.86, bg='#29292b'):
    """Garments hanging side by side: folds, sleeves' shadow, uneven hems."""
    im = canvas(w, h, bg)
    r = np.random.default_rng(seed)
    x, c = 1, None
    k = 0
    while x < w - 2:
        if k % group == 0:
            c = hexc(pal[r.integers(len(pal))])
            hem = r.uniform(long - .22, long)
        gw = int(r.integers(max(4, w // 40), max(6, w // 22)))
        x1 = min(w, x + gw)
        n = x1 - x
        sh = .62 + .5 * np.sin(np.linspace(.25, 2.6, n)) * r.uniform(.85, 1.1)
        y1 = int(h * min(.99, hem + r.uniform(-.03, .03)))
        fold = 1 - .10 * np.sin(np.linspace(0, r.uniform(4, 9), y1))[:, None]
        im[int(h * .03):y1, x:x1] = np.clip(c * r.uniform(.88, 1.08) * (sh[None, :] * fold[int(h * .03):y1])[..., None], 0, 1)
        im[:int(h * .05), x + n // 2:x + n // 2 + 1] = .7
        x = x1
        k += 1
    rect(im, 0, 0, 1, .022, '#b9bcc0')
    return im, 0


def folded(w, h, seed=1, rows=4, cols=5, pal=('#2f4d70', '#4a6a8c', '#d8d4cc', '#a8352c', '#6f6a62', '#1f2a3c'), back='#b9a182', board='#8a6a48'):
    """Stacks of folded knitwear or denim on shelves."""
    im = canvas(w, h, back)
    r = np.random.default_rng(seed)
    for j in range(rows):
        y1 = (j + 1) / rows - .07 / rows
        rect(im, 0, j / rows, 1, j / rows + .12 / rows, hexc(back) * .55)
        for i in range(cols):
            c = hexc(pal[r.integers(len(pal))])
            n = r.integers(4, 8)
            t = .72 / rows / 8
            for q in range(n):
                y = y1 - (q + 1) * t
                rect(im, (i + .08) / cols, y, (i + .92) / cols, y + t * .80, c * r.uniform(.82, 1.12))
                rect(im, (i + .08) / cols, y + t * .80, (i + .92) / cols, y + t, c * .45)
        rect(im, 0, y1, 1, (j + 1) / rows, board)
    return im, 0


def poster(w, h, a, b, seed=1, g=.7, frame='#101113'):
    """Invented film or shop poster: horizon, big round subject, title bars."""
    x, y = grid(w, h)
    im = hexc(a) + (hexc(b) - hexc(a)) * (y ** 1.2)[..., None]
    r = np.random.default_rng(seed)
    cx, cy = r.uniform(.35, .65), r.uniform(.35, .5)
    d = np.hypot((x - cx) * w / h, y - cy)
    rr = r.uniform(.12, .2)
    im = np.where((d < rr)[..., None], hexc('#fbe9c8') * (1.05 - d / rr * .4)[..., None], im)
    for i in range(3):
        rid = .62 + .08 * i + .05 * np.sin(x * r.uniform(5, 14) + i * 2) + .02 * np.sin(x * 40 + i)
        im = np.where((y > rid)[..., None], hexc(b) * (.75 - .22 * i), im)
    m = (y > .86) & (y < .90) & (x > .2) & (x < .8) | (y > .92) & (y < .935) & (x > .3) & (x < .7)
    im = np.where(m[..., None], hexc('#f4efe6'), im)
    e = np.minimum(np.minimum(x * w / h, (1 - x) * w / h), np.minimum(y, 1 - y)) < .02
    return np.clip(np.where(e[..., None], hexc(frame), im), 0, 1), np.where(e, 0, g)


def arcade(w, h, seed=1, g=1.0):
    """Game screen: horizon road, sprites and score bars in saturated light."""
    r = np.random.default_rng(seed)
    pal = [('#120a3a', '#ff3fa4', '#35e0ff'), ('#06263a', '#ffb52e', '#6dff8a'), ('#2a0a12', '#ff5a2e', '#ffe36a'), ('#0a2a1c', '#62ff9a', '#ff6ad5')][seed % 4]
    x, y = grid(w, h)
    im = hexc(pal[0]) + (hexc(pal[1]) - hexc(pal[0])) * (np.clip(1 - np.abs(y - .45) * 2.4, 0, 1) ** 2)[..., None] * .8
    road = (y > .5) & (np.abs(x - .5) < (y - .42) * .9)
    im[road] = hexc('#1c1c28')
    im[road & (np.abs(x - .5) < (y - .45) * .05) & (((1 / np.maximum(y - .42, .02)) * 1.3) % 1 < .5)] = hexc('#ffffff')
    for _ in range(9):
        cx, cy, s = r.random(), r.uniform(.12, .85), r.uniform(.03, .08)
        im[(np.abs(x - cx) < s * h / w) & (np.abs(y - cy) < s)] = hexc(pal[1 + r.integers(2)])
    rect(im, .04, .04, .38, .10, pal[2])
    rect(im, .62, .04, .96, .10, '#ffffff')
    return np.clip(im, 0, 1), np.full((h, w), g)


def plush(w, h, seed=1, pal=('#ff6fa8', '#ffd23f', '#5ac8fa', '#8ae05a', '#ff8a3d', '#c08aff', '#fff3e0'), g=.35):
    """Pile of round soft toys with eyes."""
    im = canvas(w, h, '#3a2440')
    r = np.random.default_rng(seed)
    y, x = np.mgrid[0:h, 0:w]
    n = int(60 * w / h)
    for i in range(n):
        cx, cy, s = r.uniform(0, w), (.10 + .9 * i / n) * h, r.uniform(.10, .15) * h
        c = hexc(pal[r.integers(len(pal))])
        for ox, oy, k in ((-.6, -.75, .42), (.6, -.75, .42), (0, 0, 1)):
            d = np.hypot(x - cx - ox * s, y - cy - oy * s) / (s * k)
            m = d < 1
            im[m] = (c * (1.08 - .45 * d[..., None] ** 2))[m]
        for ox in (-.3, .3):
            im[np.hypot(x - cx - ox * s, y - cy + .1 * s) < s * .13] = .08
    return np.clip(im, 0, 1), np.full((h, w), g)


def fruit(w, h, c, c2, seed=1, n=9):
    """Crate of round produce seen from above."""
    im = canvas(w, h, '#3b3026')
    r = np.random.default_rng(seed)
    y, x = np.mgrid[0:h, 0:w]
    s = h / n * .62
    for j in range(n + 1):
        for i in range(int(n * w / h) + 1):
            cx, cy = (i + .5 * (j % 2)) * h / n + r.normal(0, s * .12), j * h / n + r.normal(0, s * .12)
            d = np.hypot(x - cx + s * .2, y - cy + s * .2) / (s * 1.25)
            m = np.hypot(x - cx, y - cy) < s
            k = hexc(c) + (hexc(c2) - hexc(c)) * r.random()
            im[m] = np.clip(k * (1.18 - .65 * d[..., None] ** 2), 0, 1)[m]
    return im, 0


def carpet(w, h, seed=1, bg='#1b1830', pal=('#ff3f8e', '#28c4e8', '#ffc22e', '#7a5af0'), g=.0):
    """Arcade carpet: confetti strokes and rings on midnight blue; tiles."""
    im = canvas(w, h, bg)
    r = np.random.default_rng(seed)
    y, x = np.mgrid[0:h, 0:w]
    for _ in range(26):
        cx, cy, s, a = r.uniform(0, w), r.uniform(0, h), r.uniform(.05, .13) * h, r.uniform(0, PI)
        dx, dy = (x - cx + w / 2) % w - w / 2, (y - cy + h / 2) % h - h / 2
        c = hexc(pal[r.integers(len(pal))])
        if r.random() < .45:
            m = np.abs(np.hypot(dx, dy) - s * .7) < s * .16
        else:
            u, v = dx * math.cos(a) + dy * math.sin(a), -dx * math.sin(a) + dy * math.cos(a)
            m = (np.abs(u) < s) & (np.abs(v - np.sin(u / s * 3) * s * .25) < s * .13)
        im[m] = c * .8
    return im, np.full((h, w), g)


def lattice(w, h, c='#c98a2b', bg='#5a3410', g=.45, nx=4, ny=7):
    """Gold scallop screen of the cinema doors (int25)."""
    x, y = grid(w, h)
    im = canvas(w, h, bg)
    u, v = x * nx, y * ny
    for off in (0, 1):
        cu = np.floor(u + .5 * off) + .5 - .5 * off
        d = np.hypot((u - cu), (np.ceil((v - off) / 2) * 2 + off - v) / 2)
        for q in (.5, .32, .14):
            im[np.abs(d - q) < .045] = hexc(c)
    e = np.minimum(np.minimum(x, 1 - x) * w, np.minimum(y, 1 - y) * h) < 3
    im[e] = hexc(c)
    return im, np.where(im[..., 0] > .5, g, g * .3)


def ledwall(w, h):
    """Unlit LED video wall: warm grey cabinets with hairline joints, as photographed."""
    x, y = grid(w, h)
    im = hexc('#77706a') * (1.0 + .16 * (x - .5) - .10 * y)[..., None]
    t = np.random.default_rng(5).uniform(.985, 1.012, (8, 20))[(y * 8).astype(int), (x * 20).astype(int)]
    im = im * t[..., None]
    j = (np.minimum((x * 20) % 1, 1 - (x * 20) % 1) * w / 20 < .6) | (np.minimum((y * 8) % 1, 1 - (y * 8) % 1) * h / 8 < .6)
    return np.where(j[..., None], im * .95, im), np.full((h, w), .16)


def counter_glow(w, h):
    """Folded light front of the snack counter: dark end, bright facets, white lines (int25)."""
    x, y = grid(w, h)
    im = canvas(w, h, '#ffdf9e') * (.84 + .16 * (1 - y))[..., None]
    gl = np.full((h, w), .75) + .25 * np.clip(1 - np.abs(y - .12) * 5, 0, 1)
    for k in range(3):
        cx = (.22, .55, .82)[k]
        d = (y - .5) * .16 * (1 if k % 2 else -1)
        m = np.abs(x - cx - d) < .0035
        im[m], gl[m] = 1, 1
        f = (x > cx + d) & (x < cx + d + .06)
        im[f] = im[f] * .86
    dk = x < .10 + .06 * (1 - y)
    im[dk], gl[dk] = hexc('#3a2a20'), 0
    b = y < .05
    im[b], gl[b] = hexc('#2a211c'), 0
    return np.clip(im, 0, 1), np.clip(gl, 0, 1)


def mosaic(w, h, seed=4, bg='#c62f2a'):
    """Pin-board wall of coloured discs beside the dining hall (int23)."""
    im = canvas(w, h, bg)
    r = np.random.default_rng(seed)
    y, x = np.mgrid[0:h, 0:w]
    pal = ('#f2c230', '#2f9fd0', '#f1efe8', '#3fae5a', '#e58fb0', '#f08a2a', '#7a1f1c')
    n = 9
    for j in range(n):
        for i in range(int(n * w / h)):
            m = np.hypot(x - (i + .5) * h / n, y - (j + .5) * h / n) < h / n * .40
            im[m] = hexc(pal[r.integers(7)]) * r.uniform(.85, 1.05)
    return im, 0


def board(w, h, bg='#23282a', seed=1, g=.0, ink='#e9e4d8'):
    """Chalk board or sign with hand-drawn lines."""
    im = canvas(w, h, bg) * (.9 + .2 * noise(w, h, seed))[..., None]
    r = np.random.default_rng(seed)
    gl = np.full((h, w), g)
    rect(im, .12, .10, .88, .20, ink, gl, max(g, .0))
    for j in range(7):
        y = .32 + j * .085
        rect(im, .12, y, r.uniform(.4, .7), y + .022, hexc(ink) * .85)
        rect(im, .78, y, .88, y + .022, '#d9a23a')
    return im, gl


def equipment(w, h, seed=1):
    """Stainless kitchen line: ovens, fryers, dials, warm heat lamps."""
    im = canvas(w, h, '#b7bbbd') * (.9 + .2 * noise(w, h, seed, .5, ax=.1))[..., None]
    gl = np.zeros((h, w))
    n = 4
    for i in range(n):
        x0, x1 = i / n + .012, (i + 1) / n - .012
        k = (seed + i) % 3
        if k == 0:
            rect(im, x0, .18, x1, .62, '#26282b')
            rect(im, x0 + .02, .26, x1 - .02, .52, '#e08a35', gl, .55)
        elif k == 1:
            rect(im, x0, .10, x1, .30, '#8d9295')
            rect(im, x0 + .02, .40, x1 - .02, .88, '#9da2a5')
            rect(im, x0 + .04, .46, x1 - .04, .49, '#4c5054')
        else:
            rect(im, x0, .08, x1, .46, '#3a3d41')
            rect(im, x0 + .03, .14, x1 - .03, .38, '#a9c7d4', gl, .35)
            rect(im, x0 + .02, .56, x1 - .02, .90, '#a6abad')
        for j in range(3):
            disc(im, x0 + (x1 - x0) * (.25 + .25 * j), .68, .025, '#2a2b2d')
        rect(im, x1 + .008, 0, x1 + .016, 1, '#6d7174')
    return im, gl


def net(w, h, c='#f2c230', bg='#3a4450'):
    x, y = grid(w, h)
    u, v = (x * w / h + y) * 7 % 1, (x * w / h - y) * 7 % 1
    m = (np.minimum(u, 1 - u) < .10) | (np.minimum(v, 1 - v) < .10)
    return np.where(m[..., None], hexc(c), hexc(bg)), 0


def balls(w, h, seed=1):
    """Ball pit seen from above."""
    im = canvas(w, h, '#444a55')
    r = np.random.default_rng(seed)
    y, x = np.mgrid[0:h, 0:w]
    pal = ('#e3342f', '#ffcc22', '#2f8fe0', '#43b04a', '#f58ab5')
    s = h / 13
    for j in range(14):
        for i in range(int(14 * w / h) + 1):
            cx, cy = (i + .5 * (j % 2)) * s, j * s
            m = np.hypot(x - cx, y - cy) < s * .56
            d = np.hypot(x - cx + s * .15, y - cy + s * .15) / s
            im[m] = np.clip(hexc(pal[r.integers(5)]) * (1.2 - .9 * d[..., None] ** 2), 0, 1)[m]
    return im, 0


# ------------------------------------------------------------------ stand-alone textures (rgb, alpha)
def img_gold_fringe():
    """Curtain of fine ball chains, brightest under the light line at the top."""
    w, h = 512, 256
    x, y = grid(w, h)
    k = 85
    r = np.random.default_rng(171)
    i = (x * k).astype(int)
    ph = (x * k) % 1
    a = np.abs(ph - .5) < .36
    bead = .80 + .20 * np.sin(y * h * 1.25 + r.uniform(0, 6, k)[i])
    tone = r.uniform(.62, 1.10, k)[i] * bead * (.50 + .75 * np.exp(-y * 2.2)) * (.75 + .5 * np.cos((ph - .5) * 3))
    return np.clip(hexc('#cf8a1c') * tone[..., None], 0, 1), a.astype(float)


def img_cinema():
    """Neutral film still: dusk ridge line. The app may swap this map."""
    w, h = 512, 224
    x, y = grid(w, h)
    im = hexc('#23365f') + (hexc('#f0a765') - hexc('#23365f')) * np.clip(y * 1.35, 0, 1)[..., None]
    im = np.where((np.hypot((x - .68) * w / h, y - .52) < .11)[..., None], hexc('#ffe9bf'), im)
    for i, (c, b) in enumerate((('#7d6076', .60), ('#4c4463', .70), ('#241f38', .82))):
        rid = b + .07 * np.sin(x * (5 + 3 * i) + i * 1.7) + .025 * np.sin(x * (19 + 7 * i) + i) + .006 * np.sin(x * 90 + i)
        im = np.where((y > rid)[..., None], hexc(c), im)
    return np.clip(im, 0, 1), None


PI = math.pi
