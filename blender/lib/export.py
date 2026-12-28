"""glTF export and scene reset helpers."""
import os
import tempfile
import bpy
from . import materials as M, textures as T

# short path without spaces: some CLIs break on the OneDrive path
RAW = os.path.join('C:\\dev', 'tmp', 'nexus-raw') if os.path.isdir('C:\\dev') else os.path.join(tempfile.gettempdir(), 'nexus-raw')


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    M._mats.clear()
    M._fonts.clear()
    T._cache.clear()


def glb(path):
    """Y-up GLB, vertex colours where the material uses them, material extras (surface, transparent)."""
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_apply=False, export_extras=True, export_normals=True,
                              export_tangents=False, export_texcoords=True, export_vertex_color='MATERIAL', export_animations=False,
                              export_cameras=False, export_lights=False, export_image_format='AUTO')
