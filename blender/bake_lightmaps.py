"""Bake daytime light (sky through the roof, doors, all lamps, bounces) for one level into its Lightmap UVs.
   bash blender/run.sh blender/bake_lightmaps.py UG [samples]
Other levels are loaded as context. Output: app/public/lightmaps/level_<ID>.webp + lightmaps.json (scale factors).
Stored value v (sRGB encoded) -> outgoing light = albedo * linear(v) * scale, so in three.js: lightMapIntensity = scale * PI."""
import json
import math
import os
import sys
import time
import bpy
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from lib import export as E, render as R, lightmap as LM

args = sys.argv[sys.argv.index('--') + 1:]
lid = args[0]
spp = int(args[1]) if len(args) > 1 else 320
OUT = os.path.join(HERE, '..', 'app', 'public', 'lightmaps')
os.makedirs(OUT, exist_ok=True)
NEAR = {'LG': ['UG', 'FF', 'SF', 'TF', '4F', 'RF'], 'UG': ['LG', 'FF', 'SF', 'TF', '4F', 'RF'], 'FF': ['LG', 'UG', 'SF', 'TF', '4F', 'RF'], 'SF': ['UG', 'FF', 'TF', '4F', 'RF'],
        'TF': ['UG', 'FF', 'SF', '4F', 'RF'], '4F': ['UG', 'FF', 'SF', 'TF', 'RF'], 'RF': []}
t0 = time.time()
E.reset()
for i in NEAR[lid]:
    bpy.ops.import_scene.gltf(filepath=os.path.join(E.RAW, f'level_{i}.glb'))
before = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=os.path.join(E.RAW, f'level_{lid}.glb'))
mine = [o for o in bpy.data.objects if o not in before and o.type == 'MESH' and not o.name.endswith('_glass')]
R.setup(64, 64, spp, sky=2.0, sun=1.6, sun_rot=(28, 8, 40))
sc = bpy.context.scene
sc.cycles.max_bounces = 5
sc.cycles.diffuse_bounces = 5
sc.cycles.sample_clamp_indirect = 1.5
sc.cycles.sample_clamp_direct = 6


def area(loc, rot, sx, sy, e, col):
    a = bpy.data.lights.new('a', 'AREA')
    a.shape, a.size, a.size_y, a.energy, a.color = 'RECTANGLE', sx, sy, e, col
    o = bpy.data.objects.new('a', a)
    o.location, o.rotation_euler = loc, rot
    sc.collection.objects.link(o)


if lid != 'RF':
    area((0, 1.1, 24.0), (0, 0, 0), 15, 47, 9000, (1, .985, .955))
    area((0, 47.6, -3.6), (math.pi / 2, 0, math.pi), 15, 3, 700, (.95, .97, 1))
    area((0, -40.5, 4.0), (math.pi / 2, 0, 0), 15, 6, 1100, (.95, .97, 1))
for m in bpy.data.materials:
    if m.name.startswith('light_'):
        for n in m.node_tree.nodes:
            if n.type == 'BSDF_PRINCIPLED':
                n.inputs['Emission Strength'].default_value *= 2.5
    if m.name.split('.')[0] in ('ceiling_white', 'ceiling_dark', 'gold_mesh'):
        # the light of the many small downlights, spread evenly over the ceilings: converges, and looks the same on floors
        for n in m.node_tree.nodes:
            if n.type == 'BSDF_PRINCIPLED':
                for q in list(n.inputs['Emission Color'].links):
                    m.node_tree.links.remove(q)
                n.inputs['Emission Color'].default_value = (1, .93, .83, 1)
                n.inputs['Emission Strength'].default_value = .42
S = LM.SIZE
img = bpy.data.images.new('lm', S, S, float_buffer=True, alpha=True)
img.generated_color = (0, 0, 0, 0)
for o in mine:
    o.data.uv_layers.active_index = 1
    for m in o.data.materials:
        nt = m.node_tree
        n = nt.nodes.get('LM') or nt.nodes.new('ShaderNodeTexImage')
        n.name = 'LM'
        n.image = img
        nt.nodes.active = n
bpy.ops.object.select_all(action='DESELECT')
for o in mine:
    o.select_set(True)
bpy.context.view_layer.objects.active = mine[0]
bpy.ops.object.join()
ob = bpy.context.view_layer.objects.active
print(f'scene ready {time.time() - t0:.0f}s, faces {len(ob.data.polygons)}')
b = sc.render.bake
b.use_pass_direct = b.use_pass_indirect = True
b.use_pass_color = False
b.margin = 2
b.margin_type = 'EXTEND'
b.use_clear = True
bpy.ops.object.bake(type='DIFFUSE')
print(f'baked {time.time() - t0:.0f}s')
px = np.empty(S * S * 4, np.float32)
img.pixels.foreach_get(px)
px = px.reshape(S, S, 4)
rgb, a = px[..., :3], px[..., 3] > .5
# fill unused texels from their neighbours, then OpenImageDenoise through the compositor
fill, m = rgb.copy(), a.copy()
for _ in range(6):
    acc, cnt = np.zeros_like(fill), np.zeros((S, S, 1), np.float32)
    for ax, d in ((0, 1), (0, -1), (1, 1), (1, -1)):
        k = np.roll(m, d, ax)[..., None]
        acc += np.roll(fill, d, ax) * k
        cnt += k
    new = (~m) & (cnt[..., 0] > 0)
    fill[new] = (acc / np.maximum(cnt, 1))[new]
    m |= new
buf = np.ones((S, S, 4), np.float32)
buf[..., :3] = fill
img.pixels.foreach_set(buf.ravel())
raw_f, out_f = os.path.join(E.RAW, f'lm_{lid}_raw.exr'), os.path.join(E.RAW, f'lm_{lid}_dn.exr')
img.filepath_raw, img.file_format = raw_f, 'OPEN_EXR'
img.save()
sn = bpy.data.scenes.new('denoise')
bpy.context.window.scene = sn
sn.render.resolution_x = sn.render.resolution_y = S
sn.render.image_settings.file_format = 'OPEN_EXR'
sn.view_settings.view_transform = 'Standard' if False else sn.view_settings.view_transform
g = bpy.data.node_groups.new('dn', 'CompositorNodeTree')
g.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
i_, d_, o_ = g.nodes.new('CompositorNodeImage'), g.nodes.new('CompositorNodeDenoise'), g.nodes.new('NodeGroupOutput')
i_.image = bpy.data.images.load(raw_f)
g.links.new(i_.outputs['Image'], d_.inputs['Image'])
g.links.new(d_.outputs['Image'], o_.inputs[0])
sn.compositing_node_group = g
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c'))
sn.collection.objects.link(cam)
sn.camera = cam
sn.render.filepath = out_f
bpy.ops.render.render(write_still=True, scene='denoise')
dn = bpy.data.images.load(out_f)
px = np.empty(S * S * 4, np.float32)
dn.pixels.foreach_get(px)
rgb = np.maximum(px.reshape(S, S, 4)[..., :3], 0)
print('denoised, mean before/after', float(fill[a].mean()), float(rgb[a].mean()))
v = rgb[a].mean(1)
scale = float(np.percentile(v, 99.0))
print('irradiance/pi percentiles', np.percentile(v, [5, 25, 50, 75, 95, 99]).round(3))
rgb[:8, :8] = np.median(rgb[a], axis=0)          # neutral texel for metals, foliage and lamps
enc = np.clip(rgb / scale, 0, 1)
enc = np.where(enc <= .0031308, enc * 12.92, 1.055 * enc ** (1 / 2.4) - .055)
o8 = bpy.data.images.new('out', S, S, alpha=False)
buf = np.ones((S, S, 4), np.float32)
buf[..., :3] = enc
o8.pixels.foreach_set(buf.ravel())
o8.filepath_raw = os.path.join(E.RAW, f'lm_{lid}.png')
o8.file_format = 'PNG'
o8.save()
j = os.path.join(E.RAW, 'lightmaps.json')
d = json.load(open(j)) if os.path.exists(j) else {}
d[lid] = dict(file=f'lightmaps/level_{lid}.webp', scale=round(scale, 4), lightMapIntensity=round(scale * math.pi, 4), size=S)
json.dump(d, open(j, 'w'), indent=1)
print(f'LIGHTMAP {lid} scale {scale:.3f} {time.time() - t0:.0f}s')
