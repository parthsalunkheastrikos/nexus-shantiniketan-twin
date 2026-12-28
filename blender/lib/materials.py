"""One shared PBR material per surface type. Names are the contract with the app (see manifest.json 'materials')."""
import bpy
from . import textures as T

# c: colour (sRGB hex) | tex: texture name | t: tile size in metres (u, v) | r: roughness | m: metallic
# a: alpha (<1 -> BLEND, app decides on transparency) | mask: alpha cut-out | e: emission strength | vcol: uses COLOR_0
# ds: double sided
SPEC = {
    # stone, floors, structure
    'floor_stone':   dict(tex='floor_stone', t=(7.2, 7.2), r=.32),
    'steps_stone':   dict(tex='steps_stone', t=(7.2, 7.2), r=.38),
    'floor_lg':      dict(tex='floor_lg', t=(9.6, 9.6), r=.16),
    'floor_wood':    dict(tex='wood_floor', t=(3.2, 3.2), r=.42),
    'wood_panel':    dict(tex='wood_panel', t=(1.6, .8), r=.5),
    'panel_pale':    dict(tex='panel_pale', t=(6.0, 6.0), r=.6),
    'panel_plain':   dict(c='#cbc6bd', r=.5),
    'timber_dark':   dict(tex='timber_dark', t=(9.0, 1.8), r=.42),
    'steps_grey':    dict(tex='steps_grey', t=(4.8, 4.8), r=.6),
    'granite_black': dict(tex='granite_black', t=(4.8, 4.8), r=.24),
    'granite_pale':  dict(tex='granite_pale', t=(2.4, 2.4), r=.5),
    'marble':        dict(tex='marble', t=(4.8, 4.8), r=.12),
    'chequer':       dict(tex='chequer', t=(1.7, 1.7), r=.35),
    'cream':         dict(c='#e7e0d2', r=.7),
    'copper':        dict(c='#c98d6c', r=.35, m=.5),
    'red_gloss':     dict(c='#92171d', r=.6),
    'gloss_black':   dict(c='#09090a', r=.16),
    'wall_fox':      dict(c='#5c5b58', r=.7),
    'living_wall':   dict(tex='living_wall', t=(8, 8), r=.95),
    'stone_dark':    dict(c='#33343a', r=.42),
    'ceiling_white': dict(c='#eeeeec', r=.85),
    'ceiling_dark':  dict(c='#26282c', r=.85),
    'wall_white':    dict(c='#e4e3df', r=.75),
    'wall_dark':     dict(c='#45464a', r=.7),
    'concrete':      dict(tex='concrete', t=(4, 4), r=.85),
    # exterior
    'facade_light':  dict(tex='facade_light', nrm='facade_light', t=(4.2, 4.3), r=.55, m=.15),
    'facade_mid':    dict(tex='facade_mid', nrm='facade_mid', t=(4.2, 4.3), r=.6, m=.12),
    'facade_dark':   dict(c='#20272a', r=.6, m=.2),
    'facade_purple': dict(c='#5a0a5c', r=.5),
    'roof':          dict(tex='roof', t=(12, 12), r=.9),
    'asphalt':       dict(tex='asphalt', t=(6, 6), r=.95),
    'paving':        dict(tex='paving', t=(9.6, 9.6), r=.8),
    'grass':         dict(tex='grass', t=(5, 5), r=1),
    'turf':          dict(tex='turf', t=(4, 4), r=1),
    'solar':         dict(tex='solar', t=(1.1, 2.0), r=.2, m=.3),
    'water':         dict(tex='water', t=(6, 6), r=.08),
    'tower_glass':   dict(tex='tower_glass', t=(16, 28), r=.2, m=.4),
    'tower_office':  dict(tex='tower_office', t=(16, 28), r=.4, m=.1),
    'tower_flats':   dict(tex='tower_flats', t=(18, 25), r=.85),
    'tower_hotel':   dict(tex='tower_hotel', t=(28, 28), r=.7),
    # metal
    'mouth_dark':    dict(c='#0c0a0a', r=.9),
    'steel':         dict(c='#c3c6c9', r=.28, m=1),
    'metal_dark':    dict(c='#1d1f22', r=.45, m=.6),
    'canopy_steel':  dict(c='#33363a', r=.45, m=.5),
    'steel_white':   dict(c='#d2d6d8', r=.5, m=.2),
    'truss_dark':    dict(c='#7a8287', r=.5, m=.2),
    'fin_pale':      dict(c='#b4babd', r=.5, m=.3),
    'metal_grey':    dict(c='#80868a', r=.5, m=.6),
    'step_metal':    dict(tex='step_metal', t=(.5, .5), r=.45, m=.7),
    'rubber':        dict(c='#0f1011', r=.55),
    'gold':          dict(c='#c08a3a', r=.3, m=1),
    'gold_mesh':     dict(tex='gold_mesh', t=(1.2, 1.2), r=.45, m=.5),
    'gold_fringe':   dict(tex='gold_fringe', t=(1.6, 1), r=.45, e=.9, mask=1, ds=1),
    # glass: BLEND
    'glass_clear':   dict(c='#d8ece8', r=.04, a=.14, ds=1),
    'glass_stripe':  dict(c='#eef4f2', r=.3, a=.55, ds=1),
    'glass_shop':    dict(c='#cfdcdf', r=.04, a=.12, ds=1),
    'glass_sky':     dict(tex='sky_sheet', t=(6.8, 8.72), r=.4, a=.45, e=.8, ds=1),
    'glass_arch':    dict(c='#39434a', r=.05, a=.84, ds=1),
    'glass_facade':  dict(c='#22363d', r=.08, a=.72, ds=1),
    # light
    'light_cool':    dict(c='#f4f8ff', e=5.0),
    'light_warm':    dict(c='#ffd9a0', e=5.0),
    'billboard_a':   dict(tex='billboard_a', t=(1, 1), r=.5, e=.55),
    'billboard_b':   dict(tex='billboard_b', t=(1, 1), r=.5, e=.55),
    'tile_white':    dict(tex='tile_white', t=(2.4, 2.4), r=.3),
    'carpet_dark':   dict(c='#2a2530', r=.95),
    'light_shop':    dict(c='#fff0da', e=4.0),
    'light_shop_cool': dict(c='#f1f6ff', e=4.0),
    'light_shop_gold': dict(c='#ffd79a', e=4.0),
    'light_red':     dict(c='#ff3a30', e=4.0),
    'light_blue':    dict(c='#4f6bff', e=4.0),
    'light_green':   dict(c='#54e04a', e=3.0),
    'light_gold':    dict(c='#ffb84a', e=7.0),
    'sign_white':    dict(c='#ffffff', e=1.6),
    'disc_moon':     dict(c='#ffe2a6', e=1.8),
    'screen_cinema': dict(c='#dfe6ee', e=.9),
    'screen_led':    dict(tex='screen', t=(1, 1), e=1.4),
    # painted things: colour lives in COLOR_0
    'paint':         dict(vcol=1, r=.6),
    'paint_gloss':   dict(vcol=1, r=.22),
    'car_paint':     dict(c='#ffffff', r=.22, m=.2),
    'wrap_print':    dict(vcol=1, r=.5),
    'person':        dict(vcol=1, r=.8),
    # foliage: alpha MASK
    'leaves_tree':   dict(tex='leaves_tree', t=(1, 1), r=.85, mask=1),
    'leaves_palm':   dict(tex='leaves_palm', t=(1, 1), r=.7, mask=1),
    'leaves_hedge':  dict(tex='leaves_hedge', t=(1.2, .9), r=.8, mask=1),
    'leaves_dark':   dict(tex='leaves_dark', t=(1.2, .9), r=.8, mask=1),
    'leaves_olive':  dict(tex='leaves_olive', t=(1.2, .9), r=.8, mask=1),
    'leaves_silver': dict(tex='leaves_silver', t=(1.2, .9), r=.85, mask=1),
    'soil':          dict(c='#3a2c20', r=1),
}
_names = list(SPEC)
_idx = {n: i for i, n in enumerate(_names)}
_mats, _fonts = {}, {}


def index(n):
    return _idx[n]


def name_of(i):
    return _names[int(i)]


def tile(n):
    return SPEC[n].get('t', (1.0, 1.0))


def _lin(h):
    from .mb import srgb
    return (*srgb(h), 1.0)


def font(name=None):
    import os
    base = os.path.join(bpy.utils.resource_path('LOCAL'), 'datafiles', 'fonts')
    f = {'kn': 'NotoSansKannada-VariableFont_wdth,wght.woff2'}.get(name, 'Inter.woff2')
    if f not in _fonts:
        _fonts[f] = bpy.data.fonts.load(os.path.join(base, f))
    return _fonts[f]


def get(n):
    if n in _mats:
        return _mats[n]
    s = SPEC[n]
    m = bpy.data.materials.new(n)
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = s.get('r', .6)
    b.inputs['Metallic'].default_value = s.get('m', 0)
    col = None
    if 'c' in s:
        b.inputs['Base Color'].default_value = _lin(s['c'])
    if 'tex' in s:
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = T.image(s['tex'])
        col = t
        nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
        if s.get('mask'):
            # glTF MASK: alpha > 0.5
            g = nt.nodes.new('ShaderNodeMath'); g.operation = 'GREATER_THAN'; g.inputs[1].default_value = .5
            nt.links.new(t.outputs['Alpha'], g.inputs[0]); nt.links.new(g.outputs[0], b.inputs['Alpha'])
    if 'nrm' in s:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = T.image(s['nrm'], 'nrm')
        nm = nt.nodes.new('ShaderNodeNormalMap')
        nt.links.new(t.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    if s.get('vcol'):
        v = nt.nodes.new('ShaderNodeVertexColor'); v.layer_name = 'Color'
        nt.links.new(v.outputs['Color'], b.inputs['Base Color'])
    if 'e' in s:
        b.inputs['Emission Strength'].default_value = s['e']
        if col:
            nt.links.new(col.outputs['Color'], b.inputs['Emission Color'])
        else:
            b.inputs['Emission Color'].default_value = _lin(s['c'])
    if 'a' in s:
        b.inputs['Alpha'].default_value = s['a']
        m['transparent'] = True
    m['surface'] = n
    m.use_backface_culling = not s.get('ds')
    _mats[n] = m
    return m
