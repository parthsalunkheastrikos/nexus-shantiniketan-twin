"""Check the lightmaps: draw albedo x lightmap x scale as pure emission, no lights at all (what three.js will show).
bash blender/run.sh blender/preview_baked.py int05 corridor"""
import json, os, sys
import bpy
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from lib import render as R, export as E
from lib.cameras import CAMS, CLIP
V = dict(corridor=((-14, 0.6, 6.1), (-38, -1.5, 5.6), 18, 1000, 650), ugwalk=((-13.6, 26, 1.6), (-9, 4, 1.5), 18, 1000, 560))
lm = json.load(open(os.path.join(E.RAW, 'lightmaps.json')))
E.reset(); R.setup(100, 100, 16, sky=1.0, sun=0, exposure=.45)
for lid in lm:
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(E.RAW, f'level_{lid}.glb'))
    im = bpy.data.images.load(os.path.join(E.RAW, f'lm_{lid}.png'))
    done = set()
    for o in set(bpy.data.objects) - before:
        if o.type != 'MESH': continue
        for m in o.data.materials:
            if m.name in done or m.name.startswith(('light_', 'glass', 'screen', 'sign')): continue
            done.add(m.name); nt = m.node_tree
            b = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
            if not b: continue
            out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
            uv = nt.nodes.new('ShaderNodeUVMap'); uv.uv_map = o.data.uv_layers[1].name
            t = nt.nodes.new('ShaderNodeTexImage'); t.image = im; nt.links.new(uv.outputs[0], t.inputs[0])
            x = nt.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1
            bc = b.inputs['Base Color']
            if bc.links: nt.links.new(bc.links[0].from_socket, x.inputs[6])
            else: x.inputs[6].default_value = bc.default_value
            nt.links.new(t.outputs[0], x.inputs[7])
            e = nt.nodes.new('ShaderNodeEmission'); e.inputs[1].default_value = lm[lid]['scale']
            nt.links.new(x.outputs[2], e.inputs[0]); nt.links.new(e.outputs[0], out.inputs[0])
s = bpy.context.scene; s.cycles.max_bounces = 0
for v in sys.argv[sys.argv.index('--') + 1:]:
    if v in CAMS:
        e, t, f, r, (w, h) = CAMS[v]; q = 1000 / max(w, h)
        s.render.resolution_x, s.render.resolution_y = round(w * q), round(h * q)
        R.shot(f'{HERE}/previews/baked_{v}.jpg', e, t, fov_v=f, roll=r, near=CLIP[v])
    else:
        e, t, l, w, h = V[v]; s.render.resolution_x, s.render.resolution_y = w, h
        R.shot(f'{HERE}/previews/baked_{v}.jpg', e, t, l)
