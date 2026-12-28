"""Render the exported level GLBs. bash blender/run.sh blender/preview_levels.py <view> [...]
Views 'top_<ID>' show one level isolated; the others are photo viewpoints with all levels loaded."""
import os, sys, math, json
import bpy
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from lib import render as R, export as E
OUT = os.path.join(HERE, 'previews')
want = sys.argv[sys.argv.index('--') + 1:]
ALL = ['LG', 'UG', 'FF', 'SF', 'TF', '4F', 'RF']
# eye, target, lens, w, h
V = dict(
    fox=((0, 5.6, 10.7), (0, 25.4, 10.0), 13.5, 750, 1000),
    steps=((0, 5.4, 6.3), (0, 25, 0.2), 15, 750, 1000),
    bridges=((.8, 24.6, 10.7), (0, 0, 9.4), 17, 1000, 455),
    south=((0, -4.6, 7.0), (0, -24, 7.2), 17, 1000, 750),
    east=((-7, -2.0, 6.3), (8, -11, 13.5), 17, 750, 1000),
    up=((0, 25.0, 5.9), (0, -4, 11.5), 16, 455, 1000),
    corridor=((-14, 0.6, 6.1), (-38, -1.5, 5.6), 18, 1000, 650),
    ugwalk=((-13.6, 26, 1.6), (-9, 4, 1.5), 18, 1000, 560),
    lobby=((-6.5, -27.6, 6.1), (4, -38, .6), 14, 1000, 640),
    court=((-14, 1.5, 15.2), (-46, -16, 15.0), 16, 1000, 640),
    nykaa=((19.5, 0.2, 1.7), (27, 4.2, 1.5), 20, 1100, 620), ugeast=((14, -0.6, 1.7), (40, 1.2, 1.5), 18, 1100, 620),
    sfwest=((-15, 0.5, 10.6), (-34, -1.0, 10.3), 18, 1100, 620), green=((-6.5, -9, 14.9), (8, -14.5, 17), 24, 1000, 640),
    ffnorth=((0, 21.5, 6.6), (0, 30.3, 6.0), 17, 1300, 480),
    lghall=((0, 46, -3.8), (0, 20, -2.6), 15, 1000, 640),
)


from lib.cameras import CAMS, CLIP


def load(ids):
    for i in ids:
        bpy.ops.import_scene.gltf(filepath=os.path.join(E.RAW, f'level_{i}.glb'))
    for m in bpy.data.materials:
        nt = m.node_tree
        out = next((n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'), None)
        if not out or not out.inputs[0].links:
            continue
        if m.name.startswith('light_'):            # lamps: photometric brightness for the render only
            for n in nt.nodes:
                if n.type == 'BSDF_PRINCIPLED':
                    n.inputs['Emission Strength'].default_value *= 9
        if m.use_backface_culling:                 # single-sided like three.js: also proves the normals
            src = out.inputs[0].links[0].from_socket
            g, t, x = nt.nodes.new('ShaderNodeNewGeometry'), nt.nodes.new('ShaderNodeBsdfTransparent'), nt.nodes.new('ShaderNodeMixShader')
            nt.links.new(g.outputs['Backfacing'], x.inputs[0]); nt.links.new(src, x.inputs[1]); nt.links.new(t.outputs[0], x.inputs[2])
            nt.links.new(x.outputs[0], out.inputs[0])


for v in want:
    E.reset()
    if v.startswith('top_'):
        lid = v[4:]
        load([lid])
        z = dict(LG=-5.4, UG=0, FF=4.5, SF=9, TF=13.5, RF=24.6, **{'4F': 18})[lid]
        R.setup(1500, 900, 40, sky=1.0, sun=3.0, sun_rot=(35, 12, 30), exposure=.3)
        R.shot(f'{OUT}/level_top_{lid}.jpg', (-14, -78, z + 104), (-15, -3, z), 34)
    else:
        load(ALL)
        if v in CAMS:
            e, t, l, _, (w, h) = CAMS[v]
            q = 1000 / max(w, h)
            w, h = round(w * q), round(h * q)
        else:
            e, t, l, w, h = V[v]
        R.setup(w, h, 72, sky=3.2, sun=2.5, sun_rot=(28, 8, 40), exposure=.45)
        # daylight spreading from the translucent roof
        a = bpy.data.lights.new('sky', 'AREA'); a.shape = 'RECTANGLE'; a.size, a.size_y = 15, 47; a.energy = 9000; a.color = (1, .985, .955)
        o = bpy.data.objects.new('sky', a); o.location = (0, 1.1, 24.0); o.visible_camera = False; bpy.context.scene.collection.objects.link(o)
        for loc, rot, sz in (((0, 47.6, -3.6), (math.pi / 2, 0, math.pi), (15, 3)), ((0, -40.5, 2.2), (math.pi / 2, 0, 0), (15, 4))):   # daylight at the doors
            b = bpy.data.lights.new('door', 'AREA'); b.shape = 'RECTANGLE'; b.size, b.size_y = sz; b.energy = 700; b.color = (.95, .97, 1)
            q = bpy.data.objects.new('door', b); q.location = loc; q.rotation_euler = rot; q.visible_camera = False; bpy.context.scene.collection.objects.link(q)
        if v in CAMS:
            R.shot(f'{OUT}/view_{v}.jpg', e, t, fov_v=CAMS[v][2], roll=CAMS[v][3], near=CLIP[v])
        else:
            R.shot(f'{OUT}/view_{v}.jpg', e, t, l)
