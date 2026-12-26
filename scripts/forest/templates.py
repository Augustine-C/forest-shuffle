"""Build procedural starting points without overwriting edited Blender files."""
from pathlib import Path
import sys
import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.dont_write_bytecode = True
import flora
import mammals
import wildlife
import shapes
import rig
from forest_sources import save_template, selected_keys, species

builders = {key: module for module in (flora, mammals, wildlife) for key in module.KEYS}
roughness = {'Coat': .81, 'Leaf': .69, 'Plumage': .72, 'Shell': .39}


def material(name, roughness):
    mat = bpy.data.materials.new(name)
    if not mat.use_nodes:
        mat.use_nodes = True
    nodes = mat.node_tree.nodes
    paint = nodes.new('ShaderNodeVertexColor')
    paint.layer_name = 'Color'
    paint.location = (-480,220)
    shader = nodes.get('Principled BSDF')
    shader.inputs['Roughness'].default_value = roughness
    mat.node_tree.links.new(paint.outputs[0], shader.inputs['Base Color'])
    mat.use_backface_culling = False
    return mat


for key in selected_keys():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    builder = builders[key]
    builder.build(key)
    obj, pivots, info = shapes.finish(key, mammals.KEYS)
    tags = species[key]['tags']
    paint = 'Leaf' if builder is flora else 'Coat' if builder is mammals else 'Plumage' if 'Bird' in tags else 'Shell'
    obj.data.materials.append(material(paint, roughness[paint]))
    skel = rig.attach(obj, pivots, key)
    rig.animate(skel, key, tags)
    save_template(key, info)
