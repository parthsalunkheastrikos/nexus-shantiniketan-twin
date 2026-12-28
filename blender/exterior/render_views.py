"""Render from the solved photo cameras.
bash blender/run.sh blender/exterior/render_views.py VIEW[,VIEW...] [samples] [night] [notrees]
Writes C:/dev/tmp/nx/r_<view>.png at the photo's own pixel size (at least 1000 px wide)."""
import json, math, os, sys
import bpy
from mathutils import Matrix, Vector
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
from lib import render as R
OUT = 'C:/dev/tmp/nx'
a = sys.argv[sys.argv.index('--') + 1:]
views = a[0].split(',')
samples = int(a[1]) if len(a) > 1 and a[1].isdigit() else 24
night, notrees = 'night' in a, 'notrees' in a
CAM = json.load(open(os.path.join(HERE, 'solved.json')))['cams']
# free cameras: eye, target, lens, w, h
FREE = {
    'sedusk': ((118, -128, 62), (2, -6, 6), 34, 1600, 900),
    'north': ((-6, 92, 8), (0, 47, 10), 22, 1280, 720), 'northwest': ((-105, 100, 34), (-30, 20, 6), 28, 1280, 720), 'topdown': ((-10, -1, 260), (-10, 0, 0), 38, 1280, 960),
    'eastdoor': ((92, -22, 9), (56, 0, 6), 26, 1280, 720), 'steps': ((-3, -66, -.3), (0, -41, 4), 20, 1280, 720), 'canopy': ((3, -53, 1.0), (-1, -41, 8), 18, 1280, 720),
    'drum': ((-103, -46, -2.5), (-76, -10, 10), 24, 1000, 1200), 'roof': ((30, -95, 62), (0, 5, 24), 30, 1280, 800), 'plaza': ((-52, 60, -3.4), (30, 58, 1), 20, 1280, 560),
    'hero': ((62, -118, 26), (0, -30, 8), 26, 1600, 900),
}
# sun per view: (elevation, azimuth it shines from, energy, sky, exposure)
SUN = dict(sedusk=(8, 250, .9, .5, .75), ext03=(48, 125, 3.0, .95, .25), ext04=(52, 100, 1.3, 1.25, .2), ext05=(50, 120, 3.0, .9, .25), ext06=(58, 170, 2.6, 1.0, .25), ext08=(55, 200, 3.0, .95, .25), ext01=(0, 0, 0, .42, .9),
           ext02=(50, 140, .4, 1.2, .1), ext12=(50, 200, .4, 1.3, .3), ext13=(50, 220, .4, 1.3, .2), ext10=(0, 0, 0, .05, 1.0))
bpy.ops.wm.open_mainfile(filepath=f'{OUT}/exterior.blend')
if os.path.exists(f'{OUT}/site.blend') and 'nosite' not in a:
    with bpy.data.libraries.load(f'{OUT}/site.blend') as (src, dst):
        dst.objects = src.objects
    for o in dst.objects:
        if o and not (notrees and o.name.startswith('site_tree')):
            bpy.context.scene.collection.objects.link(o)
R.setup(1000, 600, samples, sun=1.0, sky=1.0, night=night)
s = bpy.context.scene
s.render.image_settings.file_format = 'PNG'
s.view_settings.view_transform = 'Standard'          # colours are compared with the photos, so no filmic curve
sun = bpy.data.objects['sun']
bg = s.world.node_tree.nodes['Background']
for o in s.collection.objects:
    if o.name.startswith('ext_state_2026' if 'old' in a else 'ext_wraps_2023'):
        o.hide_render = True
EM = {m.name: m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'] for m in bpy.data.materials if m.name.startswith('em_')}
DAY = {k: v.default_value for k, v in EM.items()}
NIGHT = dict(em_wrap=.55, em_lightbox=2.2, em_petal=1.2, em_sign=3.2, em_shop=1.1, em_red=1.4, em_led=2.4, em_canopy=14, em_step=22, em_wash=9)
DUSK = dict(em_wrap_2026=.2, em_ad_warm=.9, em_ad_teal=.9, em_ad_cream=.8, em_ad_rose=.9, em_wrap=.13, em_lightbox=.30, em_petal=.22, em_sign=1.0, em_shop=.30, em_red=.16, em_led=.75, em_canopy=5, em_step=8, em_wash=2.2)
for v in views:
    c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); s.collection.objects.link(o); s.camera = o
    c.clip_end, c.clip_start, c.sensor_fit, c.sensor_width = 3000, .05, 'HORIZONTAL', 36
    if v in CAM:
        q = CAM[v]; W, H = q['size']; k = 1000 / max(W, H)
        s.render.resolution_x, s.render.resolution_y = round(W * k), round(H * k)
        cy, sy, cp, sp = math.cos(q['yaw']), math.sin(q['yaw']), math.cos(q['pitch']), math.sin(q['pitch'])
        f = Vector((sy * cp, cy * cp, sp)); r = Vector((cy, -sy, 0)); u = r.cross(f)
        cr, sr = math.cos(q['roll']), math.sin(q['roll'])
        r, u = r * cr + u * sr, -r * sr + u * cr
        o.matrix_world = Matrix(((r.x, u.x, -f.x, q['x']), (r.y, u.y, -f.y, q['y']), (r.z, u.z, -f.z, q['z']), (0, 0, 0, 1)))
        c.lens, c.shift_x, c.shift_y = q['f'] * 36, -q['cx'], q['cy']
    else:
        eye, tgt, lens, W, H = FREE[v]
        s.render.resolution_x, s.render.resolution_y = W, H
        o.location = eye; o.rotation_euler = (Vector(tgt) - Vector(eye)).to_track_quat('-Z', 'Y').to_euler(); c.lens = lens
    el, az, en, sky, ex = SUN.get(v, (50, 150, 2.8, 1.0, .2)) if not night else (0, 0, 0, .06, 1.0)
    sun.data.energy = en
    sun.rotation_euler = (math.radians(90 - el), 0, math.radians(180 - az))
    dusk = v in ('ext01', 'sedusk') and not night
    bg.inputs[0].default_value = (.10, .17, .33, 1) if dusk else (.02, .03, .08, 1) if (night or v == 'ext10') else (.66, .76, .92, 1)
    bg.inputs[1].default_value = sky
    s.view_settings.exposure = ex
    for k, i in EM.items():
        i.default_value = DUSK.get(k, DAY[k]) if dusk else NIGHT.get(k, DAY[k]) if (night or v == 'ext10') else DAY[k]
    s.render.filepath = f'{OUT}/r_{v}{"_night" if night else ""}.png'
    bpy.ops.render.render(write_still=True)
    print('shot', v)
