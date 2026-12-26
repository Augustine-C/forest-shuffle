"""Rebuild the rigged library in a background Blender process."""
import json
import os
from pathlib import Path
import sys
import tempfile
import subprocess
from concurrent.futures import ThreadPoolExecutor
import bpy

source = Path(__file__).resolve().parent
sys.path.insert(0, str(source))
sys.dont_write_bytecode = True
import shapes
import flora
from forest_sources import atelier, sample_keys, load_model, root, selected_keys, stage_atelier

keys = selected_keys()
snapshot = os.getenv('FOREST_BLEND')
if snapshot:
    snapshot = Path(snapshot).resolve()
    if not snapshot.is_relative_to(root / 'generated') or snapshot.suffix != '.blend':
        raise ValueError('FOREST_BLEND must point to a .blend inside generated/')
    snapshot.parent.mkdir(parents=True, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
out = root / 'client/public/models'
if atelier:
    out = out / 'atelier'
out.mkdir(parents=True, exist_ok=True)
pack = root / 'client/node_modules/.bin/gltfpack'
summary = {}
metadata = root / 'client/src/data' / ('atelier.json' if atelier else 'habitats.json')
if os.getenv('ONLY'):
    if metadata.exists():
        summary = json.loads(metadata.read_text())

def compress(path, mobile):
    dest = out / (path.stem + ('.lite.glb' if mobile else '.glb'))
    args = ['-si','0.38','-se','0.03','-sp'] if mobile else []
    subprocess.run([str(pack), '-i',str(path),'-o',str(dest),'-kn','-km','-ke','-kv','-vtf','-cc','-ce','ext','-af','24',*args], check=True)

with tempfile.TemporaryDirectory() as tmp, ThreadPoolExecutor(4) as pool:
    futures = []
    for i, key in enumerate(keys):
        bpy.ops.object.select_all(action='DESELECT')
        obj, skel, summary[key] = load_model(key)
        if not atelier and key in ('Birch','SilverFir','Beech','DouglasFir'):
            bpy.ops.object.select_all(action='DESELECT')
            distant = Path(tmp) / (key+'.grove.glb')
            flora.grove(key)
            backdrop, _, _ = shapes.finish(key+'Grove')
            backdrop.data.materials.append(obj.active_material)
            backdrop.select_set(True)
            bpy.ops.export_scene.gltf(filepath=str(distant), use_selection=True, export_format='GLB',
                export_yup=True, export_vertex_color='ACTIVE', export_animations=False)
            subprocess.run([str(pack), '-i',str(distant),'-o',str(out/distant.name),
                '-cc','-ce','ext','-noq'], check=True)
            bpy.data.objects.remove(backdrop, do_unlink=True)
            obj.select_set(True)
            skel.select_set(True)
        path = Path(tmp) / (key+'.glb')
        bpy.ops.export_scene.gltf(filepath=str(path), use_selection=True, export_format='GLB',
            export_yup=True, export_vertex_color='ACTIVE', export_animation_mode='NLA_TRACKS',
            export_force_sampling=True, export_anim_slide_to_zero=True)
        futures.extend(pool.submit(compress, path, lite) for lite in [False,True])
        # Keep the exact shader name free for the next imported species.
        obj.active_material.name = key + '.' + obj.active_material.name
        skel.scale *= 2.5
        skel.location = ((i%10-4.5)*3.4,(i//10-4.5)*3.4,0)
    for future in futures:
        future.result()
metadata.write_text(json.dumps(summary, indent=2, sort_keys=True)+'\n')
if snapshot:
    staged = atelier and set(keys) == sample_keys
    if staged:
        stage_atelier(summary)
    elif atelier and len(keys) <= 6:
        for i, key in enumerate(keys):
            bpy.data.objects[key+'Rig'].location = ((i-(len(keys)-1)/2)*3, 0, 0)
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == 'VIEW_3D':
                view = area.spaces.active
                view.shading.color_type = 'VERTEX'
                view.shading.show_cavity = True
                view.region_3d.view_distance = 18 if atelier and len(keys) <= 6 else 42
                if atelier and len(keys) <= 6:
                    view.region_3d.view_location = (0, 0, 2.8 if staged else 1.25)
                    view.region_3d.view_rotation = (.752, .659, 0, 0)
                view.region_3d.view_perspective = 'ORTHO'
                view.overlay.show_overlays = False
    bpy.ops.wm.save_as_mainfile(filepath=str(snapshot), compress=True)
print(f'Exported {len(keys)} rigged models and lightweight variants to {out}')
