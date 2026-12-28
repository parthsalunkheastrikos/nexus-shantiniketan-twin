"""Preview rendering with Cycles (OptiX)."""
import math
import bpy
from mathutils import Vector


def setup(w=960, h=540, samples=48, exposure=0.0, sky=1.0, sun=3.0, sun_rot=(50, 0, 35), night=False):
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    p = bpy.context.preferences.addons['cycles'].preferences
    p.compute_device_type = 'OPTIX'
    p.get_devices()
    for d in p.devices:
        d.use = d.type == 'OPTIX'
    s.cycles.device = 'GPU'
    s.cycles.samples = samples
    s.cycles.use_adaptive_sampling = True
    s.cycles.use_denoising = True
    s.cycles.max_bounces = 6
    s.cycles.transparent_max_bounces = 24
    s.cycles.sample_clamp_indirect = 6
    s.render.resolution_x, s.render.resolution_y = w, h
    s.render.image_settings.file_format = 'JPEG'
    s.render.image_settings.quality = 90
    for v in ('AgX', 'Filmic', 'Standard'):
        try:
            s.view_settings.view_transform = v
            break
        except TypeError:
            pass
    s.view_settings.exposure = exposure
    wd = bpy.data.worlds.new('w')
    s.world = wd
    bg = wd.node_tree.nodes.get('Background') or wd.node_tree.nodes.new('ShaderNodeBackground')
    bg.inputs[0].default_value = (.02, .03, .08, 1) if night else (.62, .74, .92, 1)
    bg.inputs[1].default_value = sky
    if sun:
        l = bpy.data.lights.new('sun', 'SUN')
        l.energy = sun
        l.angle = .03
        l.color = (1, .95, .87)
        o = bpy.data.objects.new('sun', l)
        o.rotation_euler = [math.radians(a) for a in sun_rot]
        s.collection.objects.link(o)


def shot(path, eye, target, lens=28, shift_y=0.0, clip=2000, fov_v=None, roll=0.0, near=.05):
    s = bpy.context.scene
    cam = bpy.data.cameras.new('cam')
    cam.lens = lens
    cam.shift_y = shift_y
    cam.clip_end = clip
    cam.clip_start = near
    if fov_v:
        cam.sensor_fit = 'VERTICAL'
        cam.angle = math.radians(fov_v)
    o = bpy.data.objects.new('cam', cam)
    s.collection.objects.link(o)
    o.location = eye
    o.rotation_euler = (Vector(target) - Vector(eye)).to_track_quat('-Z', 'Y').to_euler()
    if roll:
        o.rotation_euler.rotate_axis('Z', math.radians(roll))
    s.camera = o
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print('shot', path)
