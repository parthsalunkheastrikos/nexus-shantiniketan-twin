import bpy, sys
out = sys.argv[sys.argv.index("--")+1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.mesh.primitive_cube_add()
bpy.context.object.name = "unit_TEST"
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB")
prefs = bpy.context.preferences.addons["cycles"].preferences if "cycles" in bpy.context.preferences.addons else None
if prefs:
    for t in ("OPTIX","CUDA"):
        try:
            prefs.compute_device_type = t; prefs.get_devices()
            print("DEVICES", t, [(d.name, d.type) for d in prefs.devices])
        except Exception as e: print("no", t, e)
print("engines", [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items])
