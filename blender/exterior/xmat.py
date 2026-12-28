"""Exterior materials and generated textures. Extends blender/lib/materials at run time (that file is read-only for us).
Names starting with em_ are emissive: the app drives day and night through emissiveIntensity (see MATERIALS.md)."""
import math
import os
import numpy as np
import bpy
from lib import materials as M, textures as T
from lib.mb import srgb, Block

HERE = os.path.dirname(os.path.abspath(__file__))
TEX = os.path.join(HERE, 'textures')
hexc, noise, grid, normal_from = T.hexc, T.noise, T.grid, T.normal_from

# c colour | tex own texture | nrm normal map | t tile (m) | r, m, a | e emission strength exported (day value) | ec emission colour
X = {
    'x_clad_blue':  dict(tex='clad_blue', nrm='clad_nrm', t=(4.8, 3.6), r=.62, m=.05),
    'x_clad_taupe': dict(tex='clad_taupe', nrm='clad_nrm', t=(4.8, 3.6), r=.66, m=.05),
    'x_glass':      dict(c='#1d2b30', r=.06, m=.0, a=.78, ds=1),
    'x_glass_lite': dict(c='#b9d3cd', r=.05, a=.26, ds=1),
    'x_steps':      dict(tex='steps', t=(2.4, 2.4), r=.7),
    'x_roof':       dict(tex='roofdeck', t=(12, 12), r=.9),
    'x_skysheet':   dict(tex='skysheet', t=(5.4, 5.4), r=.5),
    'em_wrap':      dict(c='#5a025e', r=.78, sp=.18, e=.06, ec='#8a1f96'),
    'em_lightbox':  dict(c='#5f0466', r=.75, sp=.2, e=.08, ec='#a24fd0'),
    'em_petal':     dict(tex='petal', t=(1, 1), r=.45, e=.22),
    'em_sign':      dict(c='#f6f4f7', r=.5, e=.35, ec='#ffffff'),
    'em_shop':      dict(c='#26363a', r=.07, a=.62, e=.05, ec='#ffcf96', ds=1),
    'em_red':       dict(c='#a81c26', r=.25, e=.18, ec='#d8303c'),
    'em_led':       dict(tex='led', t=(1, 1), r=.35, e=.45),
    'em_canopy':    dict(c='#fff3df', r=.4, e=1.2, ec='#ffe9c8'),
    'em_step':      dict(c='#ffd27a', r=.4, e=.8, ec='#ffb23e'),
    'x_foliage':    dict(tex='foliage', t=(2.6, 2.6), r=.95, sp=.1),
    'x_leaf':       dict(tex='@leaves_tree', r=.9, mask=1, ds=1, sp=.1),
    'x_grass':      dict(tex='grass', t=(9, 9), r=1, sp=.05),
    'em_wrap_2026': dict(c='#430b30', r=.76, sp=.2, e=.03, ec='#7a1a55'),
    'em_ad_warm':   dict(c='#b9772a', r=.4, e=.3, ec='#ffb04a'),
    'em_ad_teal':   dict(c='#1d5d68', r=.4, e=.3, ec='#3fc0d0'),
    'em_ad_cream':  dict(c='#d9d0bd', r=.4, e=.25, ec='#fff0d0'),
    'em_ad_rose':   dict(c='#8e2f45', r=.4, e=.3, ec='#f0607a'),
    'em_wash':      dict(c='#6a1a78', r=.4, e=.05, ec='#d43cff'),
}


# ---------------------------------------------------------------- textures
def _clad(base, seed):
    """Fibre-cement look of the real panels (ext30, ext54): 2.4 x 0.9 m sheets, streaky horizontal clouding, fine dark joints."""
    n = 1024
    x, y = grid(n)
    streak = noise(n, .75, seed, lo=3, aniso=(1, .34)) * .55 + noise(n, .35, seed + 1, lo=18, aniso=(1, .42)) * .45
    cloud = noise(n, 1.3, seed + 2, lo=2)
    r = np.random.default_rng(seed + 3)
    tone = r.uniform(.965, 1.03, (4, 2))[(y * 4).astype(int) % 4, (x * 2).astype(int) % 2]
    v = (.68 + .52 * streak + .14 * cloud) * tone
    rgb = hexc(base)[None, None] * v[..., None]
    rgb = rgb * (1 + r.standard_normal((n, n)) * .02)[..., None]
    fx, fy = (x * 2) % 1, (y * 4) % 1
    j = (np.minimum(fx, 1 - fx) < .0034) | (np.minimum(fy, 1 - fy) < .0085)
    return np.clip(np.where(j[..., None], rgb * .66, rgb), 0, 1), ~j


def t_clad_blue():
    return _clad('#a3b0bd', 301)[0]


def t_clad_taupe():
    return _clad('#8c858c', 331)[0]


def t_clad_nrm():
    h = _clad('#808080', 301)[1].astype(float)
    return normal_from(h, 1.6)


def t_steps():
    """Flamed grey granite."""
    n = 512
    c = noise(n, .9, 351)
    g = np.random.default_rng(352).standard_normal((n, n)) * .10
    x, y = grid(n)
    j = np.minimum((x * 2) % 1, 1 - (x * 2) % 1) < .004
    rgb = hexc('#8c8d8c')[None, None] * ((.86 + .24 * c) * (1 + g))[..., None]
    return np.clip(np.where(j[..., None], rgb * .7, rgb), 0, 1)


def t_roofdeck():
    n = 1024
    c = noise(n, 1.3, 361) * .7 + noise(n, .4, 362, lo=12) * .3
    x, y = grid(n)
    rgb = hexc('#ebe7de')[None, None] * (.82 + .30 * c)[..., None]
    j = (np.minimum((x * 4) % 1, 1 - (x * 4) % 1) < .006) | (np.minimum((y * 4) % 1, 1 - (y * 4) % 1) < .006)
    return np.clip(np.where(j[..., None], rgb * .84, rgb), 0, 1)


def t_skysheet():
    """Atrium roof seen from above: translucent beige sheets with darker ribs (ext03, ext24). v runs up the slope."""
    n = 512
    x, y = grid(n)
    rib = np.abs(((x * 18) % 1) - .5) < .10
    bay = np.minimum((x * 2) % 1, 1 - (x * 2) % 1) < .035
    band = np.where((x * 2) % 1 < .5, 1.0, .90)
    c = noise(n, 1.2, 371)
    rgb = hexc('#d8d0bf')[None, None] * ((.86 + .24 * c) * band)[..., None]
    rgb = np.where(rib[..., None], rgb * .86, rgb)
    return np.clip(np.where(bay[..., None], rgb * .62, rgb), 0, 1)


def t_foliage():
    """Opaque canopy pattern for the crown cores."""
    n = 512
    f = noise(n, .45, 381, lo=10) * .6 + noise(n, 1.0, 382, lo=3, hi=30) * .4
    t = np.clip((f - .34) * 3.1, 0, 1)[..., None]
    a, b, c = hexc('#27371a'), hexc('#58752f'), hexc('#8aa64a')
    return np.where(t < .6, a + (b - a) * t / .6, b + (c - b) * (t - .6) / .4)


def t_grass():
    n = 512
    f = noise(n, .8, 391) * .6 + noise(n, .2, 392, lo=30) * .4
    a, b = hexc('#59682f'), hexc('#8b9152')
    return np.clip(a + (b - a) * f[..., None] * 1.1, 0, 1)


PET = [('#ff9a4e', '#f0443c'), ('#fb6a45', '#d81f45'), ('#ef4a3c', '#b5123f'), ('#ffd94a', '#fba81f'), ('#ffa62b', '#f47c20'), ('#f8453a', '#e01c3c'), ('#e2489a', '#a62a94'), ('#8e2f9e', '#6d1c84')]


def t_petal():
    """Eight colour ramps side by side; petals use u = column, v = along the petal."""
    n = 256
    x, y = grid(n)
    k = np.clip((x * 8).astype(int), 0, 7)
    a, b = np.array([hexc(p[0]) for p in PET])[k], np.array([hexc(p[1]) for p in PET])[k]
    t = np.clip(y * 1.1 - .05, 0, 1)[..., None]
    return a + (b - a) * t


def t_led():
    """LED screen content, neutral: brand purple with a soft gradient; the wordmark is geometry."""
    n = 256
    x, y = grid(n)
    a, b, c = hexc('#5b0a75'), hexc('#8d1aa6'), hexc('#c22fb0')
    t = np.clip(.5 * x + .5 * (1 - y), 0, 1)[..., None]
    return np.clip(np.where(t < .7, a + (b - a) * t / .7, b + (c - b) * (t - .7) / .3), 0, 1)


_img = {}


def image(name):
    if name in _img:
        return _img[name]
    os.makedirs(TEX, exist_ok=True)
    fp = os.path.join(TEX, name + '.png')
    if not os.path.exists(fp):
        arr = globals()['t_' + name]()
        n = arr.shape[0]
        px = np.ones((n, n, 4), np.float32); px[..., :3] = arr
        im = bpy.data.images.new('tmp_' + name, n, n, alpha=False)
        im.pixels.foreach_set(px.ravel()); im.filepath_raw = fp; im.file_format = 'PNG'; im.save()
        bpy.data.images.remove(im)
    im = bpy.data.images.load(fp); im.name = name
    if name.endswith('nrm'):
        im.colorspace_settings.name = 'Non-Color'
    _img[name] = im
    return im


def _make(n, s):
    m = bpy.data.materials.new(n)
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = s.get('r', .6)
    b.inputs['Metallic'].default_value = s.get('m', 0)
    col = None
    if 'c' in s:
        b.inputs['Base Color'].default_value = (*srgb(s['c']), 1)
    if 'tex' in s:
        col = nt.nodes.new('ShaderNodeTexImage'); col.image = T.image(s['tex'][1:]) if s['tex'][0] == '@' else image(s['tex'])
        nt.links.new(col.outputs['Color'], b.inputs['Base Color'])
    if s.get('mask'):
        g = nt.nodes.new('ShaderNodeMath'); g.operation = 'GREATER_THAN'; g.inputs[1].default_value = .5
        nt.links.new(col.outputs['Alpha'], g.inputs[0]); nt.links.new(g.outputs[0], b.inputs['Alpha'])
    if 'sp' in s:
        b.inputs['Specular IOR Level'].default_value = s['sp']
    if 'nrm' in s:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = image(s['nrm'])
        nm = nt.nodes.new('ShaderNodeNormalMap')
        nt.links.new(t.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    if 'e' in s:
        b.inputs['Emission Strength'].default_value = s['e']
        if 'ec' in s or col is None:
            b.inputs['Emission Color'].default_value = (*srgb(s.get('ec', s.get('c'))), 1)
        else:
            nt.links.new(col.outputs['Color'], b.inputs['Emission Color'])
    if 'a' in s:
        b.inputs['Alpha'].default_value = s['a']
        m['transparent'] = True
    m['surface'] = n
    m.use_backface_culling = not s.get('ds')
    return m


def register():
    for n, s in X.items():
        if n not in M._idx:
            M.SPEC[n] = s
            M._idx[n] = len(M._names)
            M._names.append(n)
    get0 = M.get

    def get(n):
        if n in X and n not in M._mats:
            M._mats[n] = _make(n, X[n])
        return get0(n)
    if not getattr(M, '_x_patched', False):
        M.get = get
        M._x_patched = True


SOLID = ('facade_dark', 'steel_white', 'metal_grey', 'fin_pale', 'canopy_steel', 'metal_dark', 'steel', 'panel_plain', 'truss_dark', 'soil', 'paint_gloss')


def flatten(mb, names=SOLID, to='paint'):
    """Turn plain-colour materials into vertex colours of the shared 'paint' material (fewer draw calls)."""
    b = mb.freeze()
    C, Mi = b.C.copy(), b.M.copy()
    fid = np.repeat(np.arange(len(b.S)), b.S)
    for n in names:
        sel = b.M == M.index(n)
        if not sel.any():
            continue
        if 'c' in M.SPEC[n]:
            C[sel[fid]] = np.array(srgb(M.SPEC[n]['c']))
        Mi[sel] = M.index(to)
    mb.blocks = [Block(b.V, b.L, b.S, Mi, b.UV, C, b.SM, b.N)]
    mb._frozen = None
    return mb
