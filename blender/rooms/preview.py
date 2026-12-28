"""Cycles previews of a room GLB together with the shell, plus a side-by-side with the photo when there is one.

The shell is built in this process from blender/lib (read-only), so previews never depend on exported level files."""
import math
import os
import time
import traceback
import bpy
import numpy as np
from mathutils import Vector
from . import kit

OUT = os.path.join(kit.ROOT, 'blender', 'previews', 'rooms')
SHELL = {}


def reset():
    from lib import export as E
    E.reset()


def without(mb, z, poly):
    """Copy of a shell mesh without its horizontal faces at height z inside poly: shows a slab opening the shell still lacks."""
    b = mb.freeze()
    st = np.concatenate([[0], np.cumsum(b.S)[:-1]])
    c = np.add.reduceat(b.V[b.L], st) / b.S[:, None]
    lo, hi = np.minimum.reduceat(b.V[b.L, 2], st), np.maximum.reduceat(b.V[b.L, 2], st)
    keep = np.array([not (abs(q[2] - z) < .06 and h - l < .02 and kit.in_poly(q, poly)) for q, l, h in zip(c, lo, hi)])
    kl = np.repeat(keep, b.S)
    out = type(mb)(mb.name)
    out.blocks = [type(b)(b.V, b.L[kl], b.S[keep], b.M[keep], b.UV[kl], b.C[kl], b.SM[keep], None if b.N is None else b.N[kl])]
    return out


def one_sided():
    """Cycles draws back faces, the app does not: make them transparent so that inward and outward errors show."""
    for m in bpy.data.materials:
        nt = m.node_tree
        if not nt or not m.use_backface_culling or 'culled' in m:
            continue
        out = next((n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'), None)
        if out is None or not out.inputs[0].is_linked:
            continue
        g, t, x = nt.nodes.new('ShaderNodeNewGeometry'), nt.nodes.new('ShaderNodeBsdfTransparent'), nt.nodes.new('ShaderNodeMixShader')
        nt.links.new(g.outputs['Backfacing'], x.inputs[0])
        nt.links.new(out.inputs[0].links[0].from_socket, x.inputs[1])
        nt.links.new(t.outputs[0], x.inputs[2])
        nt.links.new(x.outputs[0], out.inputs[0])
        m['culled'] = True


def shell(levels, hide=(), cut=()):
    """Shell meshes of the given levels; skips a level that the library cannot build at the moment."""
    from lib import levels as LV
    mall = LV.load()
    for lid in levels:
        try:
            if lid not in SHELL:
                SHELL[lid] = LV.Level(mall, lid).build()
            for n, mb in SHELL[lid].items():
                if not any(h in n for h in hide):
                    for lv, poly in cut:
                        if lv == lid and lid == '4F':
                            mb = without(mb, kit.FLOOR[lid] + .012, poly)
                        elif lv == lid:
                            mb = without(mb, kit.FLOOR[lid] + 3.0, poly)
                    mb.to_object('shell_' + n)
        except Exception:
            print('shell level not available:', lid)
            traceback.print_exc()


def load(glb, hide=()):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=glb)
    new = [o for o in bpy.data.objects if o not in before]
    for o in new:
        if any(h in o.name for h in hide):
            o.hide_render = True
            for c in o.children_recursive:
                c.hide_render = True
    # the importer leaves COLOR_0 unconnected: multiply it into the base colour as three.js does
    for m in {s.material for o in new if o.type == 'MESH' for s in o.material_slots if s.material}:
        if not m.node_tree or not any(o.type == 'MESH' and o.data.color_attributes for o in new if m.name in [s.name for s in o.material_slots]):
            continue
        nt = m.node_tree
        b = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if b is None or any(n.type == 'VERTEX_COLOR' for n in nt.nodes) or not kit.M.SPEC.get(m.name.split('.')[0], {}).get('vcol'):
            continue
        s = b.inputs['Base Color']
        v = nt.nodes.new('ShaderNodeVertexColor')
        mix = nt.nodes.new('ShaderNodeVectorMath')
        mix.operation = 'MULTIPLY'
        if s.is_linked:
            nt.links.new(s.links[0].from_socket, mix.inputs[0])
        else:
            mix.inputs[0].default_value = s.default_value[:3]
        nt.links.new(v.outputs['Color'], mix.inputs[1])
        nt.links.new(mix.outputs[0], s)
    return new


def camera(v):
    s = bpy.context.scene
    c = bpy.data.cameras.new('cam')
    c.lens, c.clip_start, c.clip_end = v.get('lens', 24), .05, 500
    c.shift_y = v.get('shift', 0)
    o = bpy.data.objects.new('cam', c)
    s.collection.objects.link(o)
    o.location = v['eye']
    if 'yaw' in v:                                                 # level camera, degrees counter-clockwise from east
        o.rotation_euler = (math.pi / 2, 0, math.radians(v['yaw'] - 90))
    else:
        o.rotation_euler = (Vector(v['at']) - Vector(v['eye'])).to_track_quat('-Z', 'Y').to_euler()
    s.camera = o


def side_by_side(name, view, shot, photo):
    """photo | render at equal height, saved as <room>_<view>_compare.jpg"""
    def arr(fp):
        im = bpy.data.images.load(fp)
        w, h = im.size
        a = np.empty(w * h * 4, np.float32)
        im.pixels.foreach_get(a)
        bpy.data.images.remove(im)
        return a.reshape(h, w, 4)[..., :3]
    a, b = arr(photo), arr(shot)
    h = 640

    def fit(x):
        w = int(x.shape[1] * h / x.shape[0])
        i = np.clip(((np.arange(h) + .5) * x.shape[0] / h).astype(int), 0, x.shape[0] - 1)
        j = np.clip(((np.arange(w) + .5) * x.shape[1] / w).astype(int), 0, x.shape[1] - 1)
        return x[i][:, j]
    c = np.concatenate([fit(a), np.ones((h, 8, 3), np.float32), fit(b)], 1)
    px = np.ones((*c.shape[:2], 4), np.float32)
    px[..., :3] = c
    im = bpy.data.images.new('cmp', c.shape[1], c.shape[0])
    im.pixels.foreach_set(px.ravel())
    im.filepath_raw = os.path.join(OUT, f'{name}_{view}_compare.jpg')
    im.file_format = 'JPEG'
    im.save()
    bpy.data.images.remove(im)


def render(name, glb, views, want=()):
    from lib import render as R
    os.makedirs(OUT, exist_ok=True)
    last = None
    for k, v in views.items():
        if want and k not in want:
            continue
        t = time.time()
        key = (tuple(v.get('levels', ())), tuple(v.get('hide', ())), v.get('sun', 0), len(v.get('open', ())), v.get('setup') and k)
        if key != last:
            reset()
            R.setup(*v['size'], v.get('samples', 56), sky=v.get('sky', .55 if v.get('sun') else .25), sun=v.get('sun', 0), sun_rot=(35, 12, 30), exposure=v.get('exposure', .4))
            shell(v.get('levels', ()), v.get('hide', ()), v.get('open', ()))
            new = load(glb, v.get('hide', ()))
            if v.get('setup'):
                v['setup'](new)
            one_sided()
            last = key
        s = bpy.context.scene
        s.render.resolution_x, s.render.resolution_y = v['size']
        s.view_settings.exposure = v.get('exposure', .4)
        lamps = []
        for x, y, z, sx, sy, e in v.get('lamps', ()):              # soft fill that stands in for the app's image-based light
            l = bpy.data.lights.new('fill', 'AREA')
            l.shape, l.size, l.size_y, l.energy, l.color = 'RECTANGLE', sx, sy, e, (1, .95, .88)
            o = bpy.data.objects.new('fill', l)
            o.location = (x, y, z)
            o.visible_camera = False
            s.collection.objects.link(o)
            lamps.append(o)
        camera(v)
        fp = os.path.join(OUT, f'{name}_{k}.jpg')
        s.render.filepath = fp
        bpy.ops.render.render(write_still=True)
        for o in lamps:
            bpy.data.objects.remove(o)
        if v.get('photo'):
            side_by_side(name, k, fp, os.path.join(kit.ROOT, 'refs', v['photo']))
        print(f'-- {name}:{k} {time.time() - t:.1f}s')
