"""What stands in windows and on shop walls, by trade. Everything is material 'paint'.
LOG counts clothing props while a unit is built, so blender/check_displays.py can prove no beauty shop has mannequins."""
import math
import random
import numpy as np
from .mb import MB
from . import kit_interior as I

PI = math.pi
P = 'paint'
LOG = dict(mannequin=0, rack=0)

SHOES = ('crocs', 'skechers', 'metro', 'mochi', 'bata', 'aldo')
BY_NAME = {'lenskart': 'eyewear', 'zimson': 'jewel', 'toni': 'beauty', 'looks': 'beauty', 'william penn': 'tech', 'page 3': 'beauty', 'home centre': 'home',
           'spar': 'food', 'miniso': 'toys', 'fox in': 'none', 'caprese': 'shoes'}
BY_CAT = dict(fashion='cloth', anchor='cloth', beauty='beauty', jewellery='jewel', electronics='tech', food='food', home='home', services='service',
              kids='toys', entertainment='none')
CLOTHES_OK = ('fashion', 'anchor')

PAL = dict(
    cloth=I.TONES,
    shoes=('#f1efe9', '#1d1e21', '#8a5a36', '#c23a34', '#3f6fa5', '#d9b98a', '#5f6b4a', '#e08a3a'),
    beauty=('#f3c9c6', '#e7a7b0', '#f4efe6', '#c9a27a', '#9fb39a', '#d9c4e0', '#f0dcae', '#6b3a4a', '#ffffff'),
    jewel=('#2b2430', '#f1ebe0', '#c9a24a', '#5a1a24', '#1f3d38', '#e4d6bb'),
    eyewear=('#f4f2ec', '#1b1c1f', '#6b4630', '#c9a24a', '#33506b'),
    tech=('#17181b', '#d9dbde', '#2f3a48', '#4f9fd0', '#f1f2f3', '#8a8f96'),
    food=('#a5532e', '#d9a35a', '#5b7a4a', '#efe4cf', '#7b2b22', '#c98a3a', '#3a2a22'),
    home=('#8a9a86', '#c2a98a', '#efe9dd', '#b5654a', '#4f6470', '#d9c26a'),
    toys=('#e0483a', '#f2c230', '#3f8fd0', '#4fae5a', '#e98ac0', '#f6f2e9', '#8a5fc0'),
    service=('#e9ecee', '#8aa0a8', '#33506b', '#c9ccce', '#f1f0ec'),
)
PAL['none'] = PAL['service']


def kind_of(u):
    n = ' ' + u['name'].lower()
    for k, v in BY_NAME.items():
        if ' ' + k in n:
            return v
    if u['category'] == 'fashion' and any(' ' + k in n for k in SHOES):
        return 'shoes'
    return BY_CAT.get(u['category'], 'service')


def _shoe(m, x, y, z, c, s=1.0, rz=0.0):
    m.box(x, y, z, .10 * s, .27 * s, .05 * s, P, color=c, skip='B', rz=rz)
    m.box(x, y + .07 * s, z + .05 * s, .09 * s, .12 * s, .06 * s, P, color=c, skip='B', rz=rz)


def _bottle(m, x, y, z, h, c, cap='#c9a24a', r=.035):
    m.cyl(x, y, z, r, h, P, n=8, color=c, caps='T')
    m.cyl(x, y, z + h, r * .55, h * .22, P, n=6, color=cap, caps='T')


def item(m, kind, x, y, z, rnd, w=.75, base=True):
    """One window display about w wide, standing at floor height z."""
    pal = PAL[kind]
    if kind == 'none':
        return
    if kind == 'cloth':
        LOG['mannequin'] += 1
        I.mannequin(m, x, y, z, rnd.choice(I.CLOTH), rnd.uniform(-.45, .45))
        return
    hb = rnd.choice((.55, .72, .88)) if base else 0.0
    bc = rnd.choice({'jewel': ('#efe6d6', '#2b2430', '#d9cbb5'), 'tech': ('#e9ebed', '#24262a'), 'food': ('#7a5236', '#2a2725'), 'toys': ('#ffffff', '#f2c230', '#3f8fd0')}.get(kind, ('#f1eee8', '#d9cbb8', '#e6dcd0')))
    if base:
        m.box(x, y, z, w * .8, .5, hb, P, color=bc, skip='B')
        m.box(x, y, z + hb, w * .86, .55, .03, P, color='#c9a24a' if kind == 'jewel' else '#f4f2ee')
    t = z + hb + (.03 if base else 0)
    if kind == 'shoes':
        for k in range(2):
            m.box(x, y - .10 + .20 * k, t, w * .7, .2, .02 + .14 * k, P, color='#ffffff', skip='B')
            for q in (-.2, .2):
                c = rnd.choice(pal)
                for d in (-.06, .06):
                    _shoe(m, x + q + d, y - .10 + .20 * k, t + .02 + .14 * k, c, .8, .25)
    elif kind == 'beauty':
        for k in range(7):
            _bottle(m, x + (k - 3) * w * .105, y + .10 * ((k % 3) - 1), t, rnd.uniform(.10, .26), rnd.choice(pal), rnd.choice(('#c9a24a', '#ffffff', '#2a2b2e')))
        m.box(x, y + .20, t, w * .72, .03, .55, P, color=rnd.choice(pal[:5]), skip='B')
    elif kind == 'jewel':
        for q in (-.2, .2):                    # velvet neck busts with a gold line
            c = rnd.choice(('#2b2430', '#efe6d6', '#1b1c1f', '#5a1a24'))
            m.lathe([(.10, 0), (.115, .10), (.05, .24), (.045, .32)], P, n=10, x=x + q, y=y + .05, z=t, color=c)
            m.lathe([(.098, .12), (.104, .13), (.088, .15)], P, n=10, x=x + q, y=y + .05, z=t, color='#d9ae4c')
        for q in (-.1, .1):
            m.box(x + q, y - .16, t, .10, .10, .05, P, color='#f4efe4', skip='B')
            m.box(x + q, y - .16, t + .05, .03, .03, .03, P, color='#d9ae4c', skip='B')
    elif kind == 'eyewear':
        m.box(x, y + .15, t, w * .8, .03, .95, P, color='#ffffff', skip='B')
        for r_ in range(4):
            for q in range(3):
                c = rnd.choice(pal[1:])
                px, pz = x + (q - 1) * .2, t + .14 + r_ * .21
                for d in (-.04, .04):
                    m.box(px + d, y + .12, pz, .058, .02, .04, P, color=c, skip='N')
                m.box(px, y + .12, pz + .025, .04, .02, .01, P, color=c, skip='N')
    elif kind == 'tech':
        m.box(x, y + .12, t + .06, w * .72, .035, .42, P, color='#101114')
        m.box(x, y + .10, t + .08, w * .68, .012, .38, P, color=rnd.choice(('#2f6fb0', '#7a4fb0', '#3f9a7a', '#e07a3a')), skip='N')
        for q in (-.22, 0, .22):
            m.box(x + q, y - .12, t + .03, .085, .015, .17, P, color='#17181b')
            m.box(x + q, y - .13, t + .04, .075, .008, .15, P, color=rnd.choice(('#9fd0ee', '#f0c48a', '#d9d9f0')), skip='N')
    elif kind == 'food':
        for k in range(5):
            c = rnd.choice(pal)
            if k % 2:
                _bottle(m, x + (k - 2) * w * .16, y, t, rnd.uniform(.18, .3), c, '#3a2a22', .055)
            else:
                m.cyl(x + (k - 2) * w * .16, y - .06, t, .09, .09, P, n=8, r2=.11, color=c, caps='T')
        m.box(x, y + .18, t + .1, w * .6, .03, .42, P, color='#1f1c1a')
        for q in range(4):
            m.box(x, y + .16, t + .18 + q * .08, w * (.44 - .06 * (q % 2)), .01, .018, P, color='#efe4cf', skip='N')
    elif kind == 'home':
        m.lathe([(.07, 0), (.10, .10), (.05, .24), (.03, .28)], P, n=10, x=x - .18, y=y, z=t, color=rnd.choice(pal))
        m.cyl(x - .18, y, t + .30, .16, .20, P, n=12, r2=.11, color='#f4ead2', caps='')
        for k in range(3):
            m.box(x + .16, y, t + k * .10, .32, .30, .09, P, color=rnd.choice(pal), bevel=.02)
    elif kind == 'toys':
        for k in range(3):
            m.box(x - .2 + k * .14, y, t, .13, .13, .13, P, color=rnd.choice(pal), skip='B')
        m.box(x - .13, y, t + .13, .13, .13, .13, P, color=rnd.choice(pal), skip='B')
        c = rnd.choice(('#c98a45', '#e9dcc4', '#8a5a36'))
        m.ellipsoid(x + .22, y, t + .14, .11, .10, .14, P, n=8, m=5, color=c)
        m.ellipsoid(x + .22, y - .01, t + .33, .085, .08, .08, P, n=8, m=5, color=c)
        for q in (-.06, .06):
            m.ellipsoid(x + .22 + q, y, t + .40, .028, .02, .03, P, n=6, m=3, color=c)
    elif kind == 'service':
        m.box(x, y + .15, t, w * .7, .03, .75, P, color='#ffffff', skip='B')
        m.box(x, y + .13, t + .32, w * .62, .01, .38, P, color=rnd.choice(('#8aa0a8', '#33506b', '#c2a98a')), skip='N')
        for q in range(3):
            m.box(x, y + .13, t + .08 + q * .07, w * (.5 - .08 * q), .01, .02, P, color='#6d7276', skip='N')


# ------------------------------------------------------------------ wall units
SHELVES = ('open', 'cubby', 'slat', 'niche', 'ladder')


def wall_unit(kind, shelf, seed, accent, wood, w=2.3, h=2.35):
    """Wall fixture for one 2.5 m bay, back at y=0, facing -y. shelf: one of SHELVES."""
    m = MB('wall')
    r = random.Random(seed)
    pal = PAL[kind]
    d = {'open': .38, 'cubby': .36, 'slat': .30, 'niche': .26, 'ladder': .40}[shelf]
    white = '#f1eee8'

    def goods(x0, x1, z, room, dens=1.0):
        """Merchandise of the right kind on a shelf."""
        x = x0 + .03
        while x < x1 - .09:
            c = r.choice(pal)
            if kind == 'cloth':
                b = r.uniform(.24, .34)
                for k in range(r.choice((2, 3))):
                    m.box(x + b / 2, -d * .5, z + k * .055, b * .9, d * .7, .05, P, color=c if k % 2 else r.choice(pal), skip='BN')
            elif kind == 'shoes':
                b = .26
                for q in (.07, .18):
                    _shoe(m, x + q, -d * .5, z, c, .9)
            elif kind in ('beauty', 'jewel', 'eyewear'):
                b = r.uniform(.12, .20)
                m.box(x + b / 2, -d * .5, z, b * .6, .09, min(room * .8, r.uniform(.08, .24)), P, color=c, skip='BN')
            elif kind == 'tech':
                b = r.uniform(.26, .42)
                m.box(x + b / 2, -d * .45, z, b * .86, .05, min(room * .85, r.uniform(.18, .30)), P, color=c, skip='BN')
            else:
                b = r.uniform(.18, .36)
                m.box(x + b / 2, -d * .5, z, b * .84, d * .6, min(room * .85, r.uniform(.12, .32)), P, color=c, skip='BN')
            x += b / dens
    if shelf == 'open':
        m.box(0, -.02, 0, w, .04, h, P, color=white, skip='BN')
        for z in np.arange(.15, h - .2, .5):
            m.box(0, -d / 2, z, w, d, .03, P, color=wood, skip='NEW')
            goods(-w / 2, w / 2, z + .03, .45)
    elif shelf == 'cubby':
        n = 4
        c = w / n
        m.box(0, -.02, 0, w, .04, h, P, color=accent, skip='BN')
        for i in range(n + 1):
            m.box(-w / 2 + i * c, -d / 2, .1, .035, d, h - .15, P, color=wood, skip='BN')
        for j in range(5):
            m.box(0, -d / 2, .1 + j * .55, w, d, .035, P, color=wood, skip='N')
        for j in range(4):
            for i in range(n):
                if r.random() < .86:
                    goods(-w / 2 + i * c + .03, -w / 2 + (i + 1) * c - .03, .135 + j * .55, .48)
    elif shelf == 'slat':
        m.box(0, -.02, 0, w, .04, h, P, color=accent, skip='BN')
        for i in range(12):
            m.box(-w / 2 + (i + .5) * w / 12, -.055, .1, w / 12 * .55, .035, h - .1, P, color=wood, skip='BN')
        for z in (.62, 1.12, 1.62):
            m.box(0, -d / 2 - .06, z, w * .92, d, .025, P, color=white, skip='N')
            goods(-w * .45, w * .45, z + .025, .42, .8)
        m.box(0, -d * .7, 0, w, d * 1.3, .38, P, color=wood, skip='BN')
    elif shelf == 'niche':
        m.box(0, -.06, 0, w, .12, h, P, color=accent, skip='BN')
        for i in range(3):
            x = (i - 1) * w / 3
            for z in (.55, 1.35):
                m.box(x, -.13, z, w / 3 * .78, .02, .62, P, color='#fff3dc', skip='N')
                m.box(x, -.13 - d / 2, z, w / 3 * .78, d, .025, P, color=white, skip='N')
                goods(x - w * .12, x + w * .12, z + .025, .5)
        m.box(0, -d * .7, 0, w, d * 1.2, .42, P, color=white, skip='BN')
    else:   # ladder: open metal frame, dark uprights
        for x in (-w / 2 + .03, 0, w / 2 - .03):
            for y in (-.04, -d):
                m.box(x, y, 0, .03, .03, h, P, color='#24262a', skip='B')
        for z in (.35, .85, 1.35, 1.85):
            m.box(0, -d / 2 - .02, z, w, d, .03, P, color=wood)
            goods(-w / 2 + .05, w / 2 - .05, z + .03, .45, .9)
    return m


def wall_rail(seed, accent, wood, w=2.3):
    """Clothes on two wall rails, fashion only."""
    LOG_free = random.Random(seed)
    m = MB('wallrail')
    m.box(0, -.02, 0, w, .04, 2.35, P, color=accent, skip='BN')
    m.box(0, -.2, 2.05, w, .4, .04, P, color=wood, skip='N')
    for z, L in ((1.95, .80), (1.0, .72)):
        m.box(0, -.28, z, w * .96, .03, .03, P, color='#24262a')
        c = [LOG_free.choice(I.TONES) for _ in range(3)]
        for i in range(15):
            m.box(-w * .45 + i * w * .9 / 14, -.28, z - L * LOG_free.uniform(.8, 1), .055, .42, L * .9, P, color=c[i // 5], skip='T')
    return m


# ------------------------------------------------------------------ floor pieces
def floor_piece(kind, seed, accent, wood):
    """Free-standing fixture for the middle of the shop."""
    r = random.Random(seed)
    m = MB('floor')
    if kind == 'cloth' and seed % 3:
        m.stamp(I.rack(1.4, r))
        return m
    if kind == 'none':
        return m
    tall = seed % 2
    w, d, h = ((1.5, .75, .78), (1.1, 1.1, .55), (1.8, .6, .95))[seed % 3]
    if kind in ('jewel', 'beauty', 'eyewear'):
        w, d, h = 1.6, .6, .9
    if tall:
        m.box(0, 0, 0, w, d, h, P, color=accent, skip='B')
        m.box(0, 0, .0, w + .04, d + .04, .07, P, color='#24262a', skip='B')
    else:
        for sx in (-1, 1):
            m.box(sx * (w / 2 - .06), 0, 0, .06, d * .9, h, P, color='#2a2b2e', skip='BT')
    m.box(0, 0, h, w + .05, d + .05, .04, P, color=wood)
    n = max(1, int(w / .75))
    for i in range(n):
        x = (i + .5) * w / n - w / 2
        if kind == 'cloth':
            for q in (-.17, .17):
                for k in range(3):
                    m.box(x + q, 0, h + .04 + k * .05, .29, .34, .045, P, color=r.choice(PAL['cloth']), skip='B')
        else:
            item(m, kind, x, 0, h + .04, r, w=min(.75, w / n), base=False)
    return m
