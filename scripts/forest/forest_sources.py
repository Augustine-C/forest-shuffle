"""Blender source layout and conversion between scene and game coordinates."""
import json
import os
from pathlib import Path

import bpy

root = Path(__file__).resolve().parents[2]
species = json.loads((root / 'server/src/game/data/speciesData.json').read_text())
species['Sapling'] = {'type': 'Tree', 'tags': ['Tree']}
flora_keys = set(json.loads(Path(__file__).with_name('flora.json').read_text()))
anchors = {'batL', 'batR', 'perch', 'trunk', 'contact'}


def selected_keys():
    keys = set(species)
    if os.getenv('ONLY'):
        requested = {key.strip() for key in os.environ['ONLY'].split(',')}
        if requested - keys:
            raise ValueError(f'Unknown species: {requested - keys}')
        keys = requested
    return sorted(keys)


def relative_path(key):
    group = 'trees' if species[key]['type'] == 'Tree' else 'plants' if key in flora_keys else 'animals'
    return Path(group) / (key + '.blend')


def save_template(key, info):
    """Write only to staging. An artist must explicitly promote a template."""
    scene = bpy.context.scene
    scene.name = key
    for name, point in info.items():
        if name == 'height':
            continue
        marker = bpy.data.objects.new(key + '.' + name, None)
        marker.empty_display_type = 'SPHERE'
        marker.empty_display_size = .012
        x, y, z = point
        marker.location = (x, -z, y)
        scene.collection.objects.link(marker)
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == 'VIEW_3D':
                view = area.spaces.active
                view.shading.color_type = 'VERTEX'
                view.shading.show_cavity = True
                view.region_3d.view_location = (0, 0, info['height'] / 2)
                view.region_3d.view_distance = 1.7
                view.overlay.show_overlays = False
    dest = root / 'generated/templates' / relative_path(key)
    dest.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(dest), compress=True)


def load_model(key):
    """Append only the game mesh, its rig and the attachment markers."""
    path = root / 'assets/blender' / relative_path(key)
    with path.open('rb') as stream:
        if stream.read(42).startswith(b'version https://git-lfs.github.com/spec/'):
            raise ValueError(f'{path} is an LFS pointer. Run git lfs pull first.')
    with bpy.data.libraries.load(str(path)) as (src, dst):
        if key not in src.objects:
            raise ValueError(f'{path} requires a mesh named {key}')
        dst.objects = [key] + [key + '.' + a for a in sorted(anchors) if key + '.' + a in src.objects]
    obj, *markers = dst.objects
    skel = obj.parent
    if obj.type != 'MESH' or not skel or skel.type != 'ARMATURE' or skel.name != key + 'Rig':
        raise ValueError(f'{key} requires a mesh parented to {key}Rig')
    for part in (obj, skel):
        bpy.context.collection.objects.link(part)
        part.select_set(True)
    bpy.context.view_layer.objects.active = skel
    info = {'height': max(v.co.z for v in obj.data.vertices)}
    for marker in markers:
        if marker.type != 'EMPTY' or marker.parent:
            raise ValueError(f'{marker.name} must be an unparented empty')
        x, y, z = marker.location
        info[marker.name.split('.')[1]] = [x, z, -y]
    if species[key]['type'] == 'Tree' and not {'batL', 'batR', 'perch', 'trunk'} <= info.keys():
        raise ValueError(f'{key} is missing a tree attachment marker')
    return obj, skel, info
