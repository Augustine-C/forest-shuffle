"""Blender source layout and conversion between scene and game coordinates."""
import json
import os
from pathlib import Path

import bpy

root = Path(__file__).resolve().parents[2]
species = json.loads((root / 'server/src/game/data/speciesData.json').read_text())
species['Sapling'] = {'type': 'Tree', 'tags': ['Tree']}
flora_keys = set(json.loads(Path(__file__).with_name('flora.json').read_text()))
atelier = os.getenv('FOREST_STYLE') == 'atelier'
sample_keys = {'Birch', 'Sycamore', 'Beech', 'RedDeer', 'RedFox', 'Bullfinch'}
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
    dest = root / ('generated/atelier' if atelier else 'generated/templates') / relative_path(key)
    dest.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(dest), compress=True)


def load_model(key):
    """Append only the game mesh, its rig and the attachment markers."""
    path = root / ('assets/atelier' if atelier else 'assets/blender') / relative_path(key)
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
    if atelier and obj.active_material.name == 'Coat':
        # Capture paws and hooves before simplification. A sitting animal
        # can hold its forefeet clear of the ground.
        feet = []
        for leg in ('legFL', 'legFR', 'legBL', 'legBR'):
            if leg not in obj.vertex_groups:
                continue
            group = obj.vertex_groups[leg].index
            sole = [v.co for v in obj.data.vertices if v.co.z < .012 and
                    any(g.group == group and g.weight > .5 for g in v.groups)]
            if sole:
                x, y = [(min(axis) + max(axis)) / 2 for axis in zip(*sole)][:2]
                feet.append([x, 0, -y])
        if feet:
            info['feet'] = feet
    for marker in markers:
        if marker.type != 'EMPTY' or marker.parent:
            raise ValueError(f'{marker.name} must be an unparented empty')
        x, y, z = marker.location
        info[marker.name.split('.')[1]] = [x, z, -y]
    if species[key]['type'] == 'Tree' and not {'batL', 'batR', 'perch', 'trunk'} <= info.keys():
        raise ValueError(f'{key} is missing a tree attachment marker')
    return obj, skel, info


def stage_atelier(info):
    """Arrange an editable copy of the six rigs in the opening practice pose."""
    from mathutils import Vector

    def place(key, location, scale, yaw):
        rig = bpy.data.objects[key + 'Rig']
        rig.scale = (scale,) * 3
        rig.location = location
        rig.rotation_euler.z = yaw
        return rig

    def local(point):
        x, y, z = point
        return Vector((x, -z, y))

    place('Birch', (-7.68, 4.92, 0), 6.03, .278)
    place('Sycamore', (7.51, 4.91, 0), 5.67, -.072)
    place('Beech', (0, 0, 0), 5.75, 0)
    place('RedDeer', (-2.24, -.7, 0), 2.4, -.4)
    place('RedFox', (2.03, -.58, 0), 1.93, -2.7)
    bird = place('Bullfinch', (0, 0, 0), .662, -.4)
    contact = bird.rotation_euler.to_matrix() @ local(info['Bullfinch']['contact'])
    bird.location = local(info['Beech']['perch'])*5.75 - contact*bird.scale.x
