"""bash blender/run.sh blender/exterior/build_exterior.py [exterior] [site]   -> raw GLB + .blend in C:/dev/tmp/nx (no spaces)"""
import os, sys, time
import bpy
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
from exterior import xmat
xmat.register()

OUT = 'C:/dev/tmp/nx'
os.makedirs(OUT, exist_ok=True)
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def reset():
    from lib import materials as M, textures as T
    bpy.ops.wm.read_factory_settings(use_empty=True)
    M._mats.clear(); M._fonts.clear(); T._cache.clear(); xmat._img.clear()
    from exterior import xface
    xface._font.clear()


def export(name):
    kw = dict(filepath=f'{OUT}/{name}_raw.glb', export_format='GLB', export_yup=True, export_apply=True, export_image_format='AUTO',
              export_animations=False, export_cameras=False, export_lights=False, export_extras=True)
    props = bpy.ops.export_scene.gltf.get_rna_type().properties.keys()
    if 'export_vertex_color' in props:
        kw['export_vertex_color'] = 'ACTIVE'
        if 'export_active_vertex_color_when_no_material' in props:
            kw['export_active_vertex_color_when_no_material'] = False
    if 'export_gpu_instances' in props and name == 'site':
        kw['export_gpu_instances'] = True
    bpy.ops.export_scene.gltf(**{k: v for k, v in kw.items() if k in props or k == 'filepath'})
    bpy.ops.wm.save_as_mainfile(filepath=f'{OUT}/{name}.blend', compress=False)


def run(name, build):
    t = time.time()
    reset()
    n, d = build()
    export(name)
    print(f'== {name}: {n} triangles, {d} draw calls, {time.time() - t:.1f} s')


def exterior():
    from exterior import building as B
    tot = draws = 0
    for k, fn in B.NODES.items():
        mb = fn()
        ob = mb.to_object(k)
        t = mb.tris(); tot += t; draws += len(ob.data.materials)
        print(f'NODE {k:20s} {t:7d} tris  {[m.name for m in ob.data.materials]}')
    return tot, draws


def site():
    from exterior import siteplan as S
    return S.build()


for a in args or ['exterior', 'site']:
    run(a, globals()[a])
