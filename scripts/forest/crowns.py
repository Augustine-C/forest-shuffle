"""Render the actual branch silhouettes for the overhead map from the exported .blend."""
from pathlib import Path
import os
import bpy
import json

root = Path(__file__).resolve().parents[2]
directory = root / 'client/public/crowns'
atelier = os.getenv('FOREST_STYLE') == 'atelier'
if atelier:
    directory = directory / 'atelier'
directory.mkdir(parents=True, exist_ok=True)
metadata = root / 'client/src/data' / ('atelier.json' if atelier else 'habitats.json')
habitats = json.loads(metadata.read_text())
scene = bpy.context.scene
if atelier:
    for obj in scene.objects:
        if obj.type == 'MESH' and 'perch' not in habitats.get(obj.name, {}):
            obj.hide_render = True
scene.render.engine = 'BLENDER_WORKBENCH'
scene.render.resolution_x = scene.render.resolution_y = 256
scene.render.resolution_percentage = 100
scene.render.film_transparent = True
# Avoid recording local paths and changing the PNG on every identical render.
scene.render.use_stamp_filename = False
scene.render.use_stamp_date = False
scene.render.use_stamp_render_time = False
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.view_settings.view_transform = 'Standard'
scene.display.render_aa = '8'
shade = scene.display.shading
shade.light = 'STUDIO'
shade.color_type = 'VERTEX'
shade.show_cavity = True
shade.show_shadows = True
cam = bpy.data.cameras.new('Map')
cam.type = 'ORTHO'
camera = bpy.data.objects.new('Overhead',cam)
bpy.context.collection.objects.link(camera)
scene.camera = camera
for key, info in habitats.items():
    if 'perch' not in info or key not in scene.objects:
        continue
    tree = scene.objects[key]
    center = tree.parent.location.copy()
    center.z = 6
    camera.location = center
    cam.ortho_scale = max(tree.dimensions[:2])*1.02
    scene.render.filepath = str(directory / (key + '.png'))
    bpy.ops.render.render(write_still=True)
