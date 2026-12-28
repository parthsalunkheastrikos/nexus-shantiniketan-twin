"""Procedural, tileable textures painted with numpy. Nothing downloaded. Cached as PNG in blender/textures/."""
import os
import math
import numpy as np
import bpy

DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'textures')


def noise(n, beta=1.0, seed=0, lo=1, hi=1e9, aniso=(1, 1)):
    """Tileable 1/f noise, 0..1. lo/hi: band of cycles per tile."""
    r = np.random.default_rng(seed)
    f = np.fft.rfft2(r.standard_normal((n, n)))
    ky = np.fft.fftfreq(n)[:, None] * n * aniso[1]
    kx = np.fft.rfftfreq(n)[None, :] * n * aniso[0]
    k = np.hypot(kx, ky)
    k[0, 0] = 1
    a = k ** -beta * (k >= lo) * (k <= hi)
    a[0, 0] = 0
    x = np.fft.irfft2(f * a, s=(n, n))
    x = (x - x.mean()) / x.std()
    return np.clip(x * 0.2 + 0.5, 0, 1)


def hexc(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def grid(n):
    c = (np.arange(n) + .5) / n
    return np.meshgrid(c, c)          # x right, y up


def normal_from(h, strength):
    """height (0..1) -> OpenGL tangent normal map. strength = height in texels."""
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * .5 * strength
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * .5 * strength
    l = np.sqrt(dx * dx + dy * dy + 1)
    return np.stack([-dx / l * .5 + .5, -dy / l * .5 + .5, 1 / l * .5 + .5], 2)


def planks(n, rows, seed, palette, lens, tile, gap_px=1.5, speck=.05, grain=None, gap_dark=.55):
    """Horizontal planks (long side along x) of random length and tone; returns rgb, height."""
    r = np.random.default_rng(seed)
    img = np.zeros((n, n, 3)); hgt = np.ones((n, n))
    rh = n / rows
    prev = -1
    for i in range(rows):
        y0, y1 = int(round(i * rh)), int(round((i + 1) * rh))
        cuts = [0.0]
        while cuts[-1] < 1:
            cuts.append(cuts[-1] + r.choice(lens) / tile)
        cuts = np.array(cuts) / cuts[-1]
        shift = int(r.random() * n)
        row = np.zeros((y1 - y0, n, 3)); rowh = np.ones((y1 - y0, n))
        for a, b in zip(cuts[:-1], cuts[1:]):
            x0, x1 = int(a * n), int(b * n)
            j = r.choice([k for k in range(len(palette)) if k != prev or len(palette) == 1]); prev = j
            row[:, x0:x1] = palette[j] * (1 + r.uniform(-.05, .05))
            g = max(1, int(gap_px))
            rowh[:, x0:x0 + g] = 0
        rowh[:max(1, int(gap_px)), :] = 0
        img[y0:y1] = np.roll(row, shift, 1); hgt[y0:y1] = np.roll(rowh, shift, 1)
    s = np.random.default_rng(seed + 9).standard_normal((n, n)) * speck
    img = img * (1 + s[..., None])
    if grain is not None:
        img = img * (1 + (grain[..., None] - .5))
    img = img * (gap_dark + (1 - gap_dark) * hgt[..., None])
    return np.clip(img, 0, 1), hgt


# ---- painters: each returns dict(rgb=..., nrm=..., a=...)
def t_floor_stone():
    n = 1024
    pal = [hexc(c) for c in ('#b9b6b0', '#a9a6a1', '#8b8986', '#747372', '#55565a', '#c4c1bb')]
    rgb, h = planks(n, 12, 5, pal, [1.2, 1.8, 2.4, 3.6], 7.2, 1, .055)
    rgb *= (.94 + .12 * noise(n, 1.2, 3))[..., None]
    return dict(rgb=rgb)


def t_floor_lg():
    """LG hall and corridors: near-black polished stone with thin paler cross bands of broken length (int30, int163)."""
    n = 1024
    pal = [hexc(c) for c in ('#2b2c2f', '#303135', '#27282b', '#37383c')]
    rgb, h = planks(n, 16, 60, pal, [2.4, 3.6, 4.8], 9.6, 1, .07)
    r = np.random.default_rng(61)
    for i in range(8):
        y0 = int((i + .5) * n / 8)
        x0, w = int(r.random() * n), int(r.uniform(.35, .85) * n)
        ix = np.arange(x0, x0 + w) % n
        rgb[y0:y0 + 13, ix] = hexc('#85868a') * (1 + r.standard_normal((13, w)) * .05)[..., None]
    return dict(rgb=np.clip(rgb, 0, 1))


def t_steps_stone():
    n = 1024
    pal = [hexc(c) for c in ('#46474b', '#54555a', '#3b3c40', '#616267', '#4c4d52')]
    rgb, h = planks(n, 12, 11, pal, [1.2, 1.8, 2.4, 3.6], 7.2, 1, .08)
    return dict(rgb=rgb)


def t_wood_floor():
    n = 1024
    g = noise(n, .9, 21, aniso=(1, .06)) * .5 + noise(n, .6, 22, lo=8, aniso=(1, .1)) * .5
    pal = [hexc(c) for c in ('#8d6748', '#7c583c', '#9a7452', '#86603f', '#74523a')]
    rgb, h = planks(n, 20, 4, pal, [.9, 1.2, 1.5], 3.2, 1, .02, grain=g * .7 + .15)
    return dict(rgb=rgb)


def t_wood_panel():
    n = 512
    g = noise(n, .9, 31, aniso=(1, .05)) * .6 + noise(n, .6, 32, lo=6, aniso=(1, .08)) * .4
    rgb = hexc('#9c6b43')[None, None] * (.6 + .8 * g[..., None])
    x, y = grid(n)
    seam = (np.abs(((y * 4) % 1) - .5) < .492)
    return dict(rgb=np.clip(rgb * (.45 + .55 * seam[..., None]), 0, 1))


def t_panel_pale():
    """Gallery fronts and upper walls: near-white polished plaster panels, soft cloudy mottling, few fine joints (int03)."""
    n = 1024
    c = noise(n, 1.7, 41, lo=2) * .7 + noise(n, 1.0, 42, lo=10) * .3
    x, y = grid(n)
    tone = np.random.default_rng(44).uniform(.975, 1.015, (2, 2))[(y * 2).astype(int), (x * 2).astype(int)]
    rgb = hexc('#c8c1b6')[None, None] * ((.88 + .23 * c) * tone)[..., None]
    rgb = rgb * (1 + np.random.default_rng(43).standard_normal((n, n)) * .010)[..., None]
    fx, fy = (x * 2) % 1, (y * 2) % 1
    j = (np.minimum(fx, 1 - fx) < .0022) | (np.minimum(fy, 1 - fy) < .0022)
    return dict(rgb=np.clip(np.where(j[..., None], rgb * .72, rgb), 0, 1))


def t_timber_dark():
    """Bridge fascias: walnut-look boards, long continuous horizontal grain, hardly any joints (int03)."""
    n = 1024
    g = noise(n, .8, 45, aniso=(1, .012)) * .5 + noise(n, .35, 46, lo=10, aniso=(1, .010)) * .5
    x, y = grid(n)
    row = np.random.default_rng(47).uniform(.95, 1.05, 6)[(y * 6).astype(int)]
    seam = np.minimum((y * 6) % 1, 1 - (y * 6) % 1) < .018
    rgb = hexc('#957a67')[None, None] * ((.70 + .60 * g) * row)[..., None]
    return dict(rgb=np.clip(np.where(seam[..., None], rgb * .80, rgb), 0, 1))


def t_granite_black():
    n = 1024
    pal = [hexc(c) for c in ('#262729', '#2c2d30', '#212224', '#47484b')]
    rgb, h = planks(n, 8, 48, pal, [1.2, 1.2, 2.4], 4.8, 1, .10)
    return dict(rgb=rgb)


def t_sky_sheet():
    """Translucent roof sheet: uneven white and grey bands between the glazing bars, broken at some trusses (int66)."""
    n = 512
    x, y = grid(n)
    r = np.random.default_rng(230)
    t = r.choice((1.0, .98, .93, .80, .74), size=(4, 8), p=(.34, .22, .16, .16, .12))
    v = t[(y * 4).astype(int), (x * 8).astype(int)] * (.96 + .08 * noise(n, 1.4, 231))
    return dict(rgb=np.clip(hexc('#f3f5f5')[None, None] * v[..., None], 0, 1))


def _billboard(bg, blob, bar, txt, seed):
    """Invented poster art: colour blocks, a round subject and headline bars. No brand, no words."""
    n = 512
    x, y = grid(n)
    r = np.random.default_rng(seed)
    rgb = hexc(bg) * (1.05 - .25 * y)[..., None]
    d = np.hypot(x - .62, y - .42)
    for i, (c, rad) in enumerate(blob):
        ox, oy = r.uniform(-.05, .05, 2)
        m = np.hypot(x - .62 - ox, y - .42 - oy) < rad * (1 + .06 * np.sin(6 * np.arctan2(y - .42, x - .62) + i))
        rgb = np.where(m[..., None], hexc(c) * (.85 + .3 * np.clip(1 - d / rad, 0, 1))[..., None], rgb)
    for x0, x1, y0, y1 in ((.07, .48, .78, .88), (.07, .38, .64, .74), (.07, .30, .55, .585), (.07, .34, .49, .525)):
        m = (x > x0) & (x < x1) & (y > y0) & (y < y1) & (((x * 23) % 1) > .10)
        rgb = np.where(m[..., None], hexc(txt), rgb)
    rgb = np.where((y < .10)[..., None], hexc(bar), rgb)
    return dict(rgb=np.clip(rgb, 0, 1))


def t_billboard_a():
    return _billboard('#f2c23a', [('#fff3da', .30), ('#d2492f', .23), ('#7fa63b', .12), ('#f7e3a8', .06)], '#c43428', '#b02a22', 221)


def t_billboard_b():
    return _billboard('#1f5f73', [('#dfeef0', .29), ('#e9a24a', .21), ('#7a3b2e', .13), ('#fbe7c6', .05)], '#123c4a', '#f4f1ea', 222)


def t_tile_white():
    n = 512
    x, y = grid(n)
    j = (np.minimum((x * 8) % 1, 1 - (x * 8) % 1) < .02) | (np.minimum((y * 8) % 1, 1 - (y * 8) % 1) < .02)
    return dict(rgb=np.where(j[..., None], hexc('#a9aaa8'), hexc('#d9d9d5') * (.95 + .1 * noise(n, 1, 223))[..., None]))


def t_steps_grey():
    n = 1024
    pal = [hexc(c) for c in ('#7d7c7b', '#737272', '#868583')]
    rgb, h = planks(n, 8, 57, pal, [1.2, 1.2, 1.2], 4.8, 1, .09)
    return dict(rgb=rgb)


def t_granite_pale():
    n = 512
    s = np.random.default_rng(49).standard_normal((n, n)) * .06
    c = noise(n, 1, 50)
    return dict(rgb=np.clip(hexc('#a9a7a1')[None, None] * ((.92 + .16 * c) * (1 + s))[..., None], 0, 1))


def t_marble():
    n = 1024
    w = noise(n, 1.7, 52) * 6
    v = np.abs(np.sin((w + noise(n, 1.2, 53) * 2) * math.pi)) ** .35
    x, y = grid(n)
    j = (np.minimum((x * 6) % 1, 1 - (x * 6) % 1) < .006) | (np.minimum((y * 6) % 1, 1 - (y * 6) % 1) < .006)
    rgb = hexc('#ddd3c6')[None, None] * (.84 + .18 * v)[..., None]
    return dict(rgb=np.clip(np.where(j[..., None], rgb * .85, rgb), 0, 1))


def t_chequer():
    n = 512
    x, y = grid(n)
    u, v = ((x + y) * 2) % 2, ((x - y) * 2) % 2
    k = (np.floor(u) + np.floor(v)) % 2
    return dict(rgb=np.where(k[..., None] > 0, hexc('#ded4bf'), hexc('#1e1d1c')) * (.94 + .12 * noise(n, 1, 54))[..., None])


def t_living_wall():
    n = 1024
    d = noise(n, .15, 56, lo=60)
    f = noise(n, 1.8, 55, hi=9) + (noise(n, .3, 58, lo=20) - .5) * .22 + (d - .5) * .10
    pal = [hexc(c) for c in ('#35531f', '#4f7a2c', '#5f8c33', '#46683a')]
    k = np.clip(((f - .25) * 8).astype(int), 0, 3)
    rgb = np.array(pal)[k] * (.15 + 1.7 * d)[..., None]
    return dict(rgb=np.clip(rgb, 0, 1))


def _facade(base, alt, seed):
    """Mottled stone-like metal cassettes: soft clouding, faint chips in courses, fine joints (ext01, ext04)."""
    n = 1024
    r = np.random.default_rng(seed)
    rows, cols = 24, 10
    chip = np.zeros((n, n)); h = np.ones((n, n))
    ys = np.round(np.linspace(0, n, rows + 1)).astype(int)
    xs = np.round(np.arange(cols + 1) * n / cols).astype(int)
    for i in range(rows):
        row = np.zeros(n)
        for j in range(cols):
            row[xs[j]:xs[j + 1]] = r.choice((-.09, -.03, 0, .03, .10), p=(.14, .2, .3, .2, .16))
        chip[ys[i]:ys[i + 1]] = np.roll(row, int(r.random() * n))
    x, y = grid(n)
    j = (np.minimum((x * 7) % 1, 1 - (x * 7) % 1) < .012) | (np.minimum((y * 4) % 1, 1 - (y * 4) % 1) < .008)
    h[j] = 0
    cloud = noise(n, 1.1, seed + 2, lo=3) * .55 + noise(n, .55, seed + 3, lo=14) * .45
    t = np.clip((cloud - .5) * 1.7 + chip * .8 + .28, 0, 1)[..., None]
    img = hexc(base) * .86 + (hexc(alt) * 1.06 - hexc(base) * .86) * t
    img = img * (1 + r.standard_normal((n, n)) * .03)[..., None] * (.80 + .20 * h[..., None])
    return dict(rgb=np.clip(img, 0, 1), nrm=normal_from(np.clip(h * .7 + cloud * .5, 0, 1), 1.2))


def t_facade_light():
    return _facade('#95a0aa', '#adb7bf', 51)


def t_facade_mid():
    return _facade('#7c7578', '#938c8d', 61)


def t_concrete():
    n = 512
    c = noise(n, 1.2, 71) * .6 + noise(n, .5, 72, lo=8) * .4
    return dict(rgb=np.clip(hexc('#a9a7a2')[None, None] * (.8 + .4 * c[..., None]), 0, 1))


def t_asphalt():
    n = 512
    c = noise(n, 1.0, 81)
    s = np.random.default_rng(82).standard_normal((n, n)) * .09
    return dict(rgb=np.clip(hexc('#6e6c69')[None, None] * ((.85 + .3 * c) * (1 + s))[..., None], 0, 1))


def t_paving():
    n = 1024
    pal = [hexc(c) for c in ('#8f8e8b', '#7d7c7a', '#9d9b97', '#6b6b6b', '#868583')]
    rgb, h = planks(n, 16, 91, pal, [.6, 1.2, 1.2, 1.8], 9.6, 2, .05)
    return dict(rgb=rgb)


def t_grass():
    n = 512
    c = noise(n, .9, 101) * .5 + noise(n, .2, 102, lo=20) * .5
    a, b = hexc('#4f6b2a'), hexc('#7e9440')
    return dict(rgb=np.clip(a + (b - a) * c[..., None] * 1.1, 0, 1))


def t_turf():
    n = 512
    c = noise(n, .1, 111, lo=30) * .7 + noise(n, 1.0, 112) * .3
    a, b = hexc('#3c7a2c'), hexc('#6aa545')
    x, y = grid(n)
    st = np.where((x * 2) % 1 < .5, 1.0, .93)
    return dict(rgb=np.clip((a + (b - a) * c[..., None]) * st[..., None], 0, 1))


def t_roof():
    n = 1024
    c = noise(n, 1.3, 121) * .7 + noise(n, .4, 122, lo=12) * .3
    rgb = hexc('#cfcac0')[None, None] * (.78 + .42 * c[..., None])
    x, y = grid(n)
    j = (np.minimum((x * 4) % 1, 1 - (x * 4) % 1) < .008) | (np.minimum((y * 4) % 1, 1 - (y * 4) % 1) < .008)
    return dict(rgb=np.clip(np.where(j[..., None], rgb * .78, rgb), 0, 1))


def t_solar():
    n = 512
    x, y = grid(n)
    fr = (np.minimum(x, 1 - x) < .012) | (np.minimum(y, 1 - y) < .02)
    cell = (np.minimum((x * 6) % 1, 1 - (x * 6) % 1) < .03) | (np.minimum((y * 10) % 1, 1 - (y * 10) % 1) < .03)
    c = np.where(cell[..., None], hexc('#6f7f95'), hexc('#142243') * (.9 + .3 * noise(n, 1, 131)[..., None]))
    return dict(rgb=np.where(fr[..., None], hexc('#c9ccd0'), c))


def _leafmask(n, leaves, vein=True):
    """leaves: (x, y, angle, length, width, tone)"""
    x, y = grid(n)
    rgb = np.zeros((n, n, 3)); a = np.zeros((n, n))
    for lx, ly, an, ln, wd, col in leaves:
        c, s = math.cos(an), math.sin(an)
        u = ((x - lx) * c + (y - ly) * s) / ln
        v = (-(x - lx) * s + (y - ly) * c) / wd
        w = np.sin(np.clip(u, 0, 1) ** .8 * math.pi)
        m = (u > 0) & (u < 1) & (np.abs(v) < w)
        sh = .82 + .3 * (v * .5 + .5) + .10 * u
        if vein:
            sh = np.where(np.abs(v) < .07, sh * .8, sh)
        rgb[m] = (col[None] * sh[m][:, None]); a[m] = 1
    return np.clip(rgb, 0, 1), a


def _bleed(rgb, a, it=24):
    """Spread colour into transparent texels so mip-maps do not get dark fringes."""
    rgb = rgb.copy(); m = a > 0
    for _ in range(it):
        acc = np.zeros_like(rgb); cnt = np.zeros(m.shape)
        for ax, d in ((0, 1), (0, -1), (1, 1), (1, -1)):
            mm = np.roll(m, d, ax); acc += np.roll(rgb, d, ax) * mm[..., None]; cnt += mm
        new = (~m) & (cnt > 0)
        rgb[new] = acc[new] / cnt[new][:, None]; m |= new
    rgb[~m] = rgb[m].mean(0)
    return rgb


def t_leaves_tree():
    n = 512
    r = np.random.default_rng(141)
    L = []
    cols = [hexc(c) for c in ('#4c6b26', '#5d7f2e', '#6f9438', '#41601f', '#83a546')]
    for _ in range(300):
        t, d = r.uniform(0, 2 * math.pi), math.sqrt(r.random()) * .40
        L.append((.5 + d * math.cos(t), .5 + d * math.sin(t), t + r.normal(0, .9), r.uniform(.07, .11), r.uniform(.017, .026), cols[r.integers(5)]))
    rgb, a = _leafmask(n, L)
    return dict(rgb=_bleed(rgb, a), a=a)


def t_leaves_palm():
    """Fan of narrow leaflets: the lady palms in front of the amphitheatre."""
    n = 512
    r = np.random.default_rng(151)
    cols = [hexc(c) for c in ('#5f8f2c', '#77a838', '#8fbe4a', '#4f7c26')]
    L = []
    for i in range(16):
        an = math.pi * (.02 + .96 * i / 15) + r.normal(0, .05)
        L.append((.5, .06, an, r.uniform(.62, .88) * (.62 + .38 * math.sin(an)), r.uniform(.020, .030), cols[r.integers(4)]))
    rgb, a = _leafmask(n, L)
    x, y = grid(n)
    st = (np.abs(x - .5) < .010) & (y < .12)
    rgb[st] = hexc('#6d7c3a'); a[st] = 1
    return dict(rgb=_bleed(rgb, a), a=a)


def t_leaves_dark():
    return t_leaves_hedge(('#23401c', '#2f5224', '#1c3318', '#3d6330'), 162)


def t_leaves_olive():
    return t_leaves_hedge(('#6f8a34', '#8aa348', '#5c7530', '#a3b65c'), 163)


def t_leaves_silver():
    return t_leaves_hedge(('#6d7c5c', '#8a9676', '#54644a', '#9fa88c'), 164)


def t_leaves_hedge(pal=('#4a7424', '#5f8d30', '#77a43f', '#3c621d'), seed=161):
    n = 512
    r = np.random.default_rng(seed)
    cols = [hexc(c) for c in pal]
    L = []
    for i in range(520):
        x = r.random(); y = r.random() ** 1.1 * .86
        L.append((x, y, r.uniform(.15, math.pi - .15), r.uniform(.07, .12), r.uniform(.016, .026), cols[r.integers(4)]))
        if x < .12: L.append((x + 1, *L[-1][1:]))
        if x > .88: L.append((x - 1, *L[-2][1:]) if False else (x - 1, y, *L[-1][2:]))
    rgb, a = _leafmask(n, L)
    return dict(rgb=_bleed(rgb, a), a=a)


def t_gold_fringe():
    n = 512
    r = np.random.default_rng(171)
    x, y = grid(n)
    k = 64
    ph = (x * k) % 1
    idx = (x * k).astype(int)
    ln = r.uniform(.0, .10, k)[idx]
    a = (np.abs(ph - .5) < .30) & (y > ln)
    tone = r.uniform(.7, 1.15, k)[idx] * (.62 + .55 * y)
    return dict(rgb=np.clip(hexc('#d9992e')[None, None] * tone[..., None], 0, 1), a=a.astype(float))


def t_gold_mesh():
    """Perforated bronze ceiling tiles of the south lobby."""
    n = 512
    x, y = grid(n)
    hx, hy = (x * 32) % 1 - .5, (y * 32) % 1 - .5
    hole = (np.abs(hx) < .30) & (np.abs(hy) < .30)
    fr = (np.minimum(x, 1 - x) < .012) | (np.minimum(y, 1 - y) < .012)
    c = np.where(hole[..., None], hexc('#1d140a'), hexc('#a9772f') * (.85 + .3 * noise(n, 1.2, 181)[..., None]))
    return dict(rgb=np.where(fr[..., None], hexc('#17130e'), c))


def t_step_metal():
    n = 256
    x, y = grid(n)
    g = ((x * 32) % 1) < .45
    rgb = np.where(g[..., None], hexc('#33363a'), hexc('#8d9196'))
    return dict(rgb=rgb)


def t_screen():
    """Neutral LED content: soft purple field with blossoms. The app can swap this map."""
    n = 512
    x, y = grid(n)
    a, b, c = hexc('#4a0d5c'), hexc('#a3257f'), hexc('#f08a4b')
    t = np.clip(.55 * x + .6 * y, 0, 1)[..., None]
    rgb = np.where(t < .6, a + (b - a) * (t / .6), b + (c - b) * ((t - .6) / .4))
    r = np.random.default_rng(191)
    for _ in range(11):
        cx, cy, s, ro = r.random(), r.random(), r.uniform(.05, .13), r.random() * 6.28
        dx, dy = (x - cx), (y - cy) * .56
        th, d = np.arctan2(dy, dx) + ro, np.hypot(dx, dy) / s
        m = d < (.45 + .55 * np.abs(np.cos(2.5 * th)))
        rgb = np.where(m[..., None], rgb * .55 + .45 * hexc('#ffb45e'), rgb)
    return dict(rgb=np.clip(rgb, 0, 1))


def _tower(wall, glass, alt, band, seed, cols=8, rows=8, mull=.04, strip=False):
    n = 512
    r = np.random.default_rng(seed)
    x, y = grid(n)
    cx, cy = (x * cols), (y * rows)
    fx, fy = cx % 1, cy % 1
    tone = r.random((rows, cols))[cy.astype(int) % rows, cx.astype(int) % cols][..., None]
    g = hexc(glass) + (hexc(alt) - hexc(glass)) * tone
    win = (fy > band) & ((np.minimum(fx, 1 - fx) > mull) | strip)
    rgb = np.where(win[..., None], g, hexc(wall))
    if strip:
        rgb = np.where((win & (np.minimum(fx, 1 - fx) < .03))[..., None], rgb * .7, rgb)
    return dict(rgb=np.clip(rgb, 0, 1))


def t_tower_glass():
    return _tower('#5f7285', '#3f5a75', '#86a3b8', .10, 201, strip=True)


def t_tower_office():
    return _tower('#d9dcdd', '#46596b', '#8fa6b5', .42, 202, strip=True)


def t_tower_flats():
    return _tower('#d8d2c6', '#4e5358', '#8a8f92', .45, 203, cols=6, mull=.24)


def t_tower_hotel():
    return _tower('#ece9e2', '#4f7f80', '#7da7a4', .5, 204, cols=8, mull=.2)


def t_water():
    n = 512
    c = noise(n, 1.0, 211, lo=3, hi=30)
    x, y = grid(n)
    j = (np.minimum((x * 10) % 1, 1 - (x * 10) % 1) < .03) | (np.minimum((y * 10) % 1, 1 - (y * 10) % 1) < .03)
    rgb = hexc('#2f9fc0')[None, None] * (.8 + .5 * c[..., None])
    return dict(rgb=np.clip(np.where(j[..., None], rgb * 1.15, rgb), 0, 1))


_cache = {}


def image(name, kind='rgb', force=False):
    """Return a bpy image for texture `name`; kind: rgb | nrm."""
    key = (name, kind)
    if key in _cache:
        return _cache[key]
    os.makedirs(DIR, exist_ok=True)
    fp = os.path.join(DIR, f'{name}_{kind}.png')
    if force or not os.path.exists(fp):
        d = globals()['t_' + name]()
        for k in ('rgb', 'nrm'):
            if k not in d:
                continue
            arr = d[k]; n = arr.shape[0]
            px = np.ones((n, n, 4), np.float32)
            px[..., :3] = arr
            if k == 'rgb' and 'a' in d:
                px[..., 3] = d['a']
            im = bpy.data.images.new(f'{name}_{k}', n, n, alpha='a' in d)
            im.alpha_mode = 'STRAIGHT' if 'a' in d else 'NONE'
            im.pixels.foreach_set(px.ravel())
            im.filepath_raw = os.path.join(DIR, f'{name}_{k}.png')
            im.file_format = 'PNG'
            im.save()
            bpy.data.images.remove(im)
    im = bpy.data.images.load(fp)
    im.name = f'{name}_{kind}'
    if kind == 'nrm':
        im.colorspace_settings.name = 'Non-Color'
    _cache[key] = im
    return im
